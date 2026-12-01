// les-td/2 browser transport. It owns runtime preview only; it never edits the project.
import { maskFrame } from './light.js';

export const TD_PROTOCOL = 'les-td/2';
const PROFILE = Object.freeze({ handshakeMs: 4000, layoutAckMs: 4000, heartbeatMs: 3000, staleMs: 1000, maxPayloadBytes: 2_000_000, reconnectBaseMs: 500, reconnectMaxMs: 8000 });
let sessionSerial = 0;
const nextSession = () => globalThis.crypto?.randomUUID?.() ?? `les-${Date.now()}-${++sessionSerial}`;

export function stableLayout(registry, revision) {
  const elements = registry.map(p => ({
    id: p.id, kind: p.kind, objectId: p.objectId, stripId: p.stripId, physicalAddress: p.address,
    placementState: p.placementState, position: p.position, status: p.status, groups: p.groups,
  }));
  const canonical = JSON.stringify({ schema: TD_PROTOCOL, elements });
  let hash = 2166136261;
  for (const byte of new TextEncoder().encode(canonical)) hash = Math.imul(hash ^ byte, 16777619);
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return { layoutId: `${revision}-${hex}`, layoutRevision: revision, hash: `fnv1a32:${hex}`, canonical, elements };
}

export function createTDClient(options) {
  let { registry, owner, url, WebSocketImpl = globalThis.WebSocket, autoReconnect = true } = options;
  if (!Array.isArray(registry) || !owner || !url || typeof WebSocketImpl !== 'function') throw new Error('TD client needs registry, owner, URL and WebSocket');
  const profile = { ...PROFILE, ...(options.profile ?? {}) };
  const now = options.now ?? (() => Date.now());
  const setTimer = options.setTimeoutFn ?? globalThis.setTimeout;
  const clearTimer = options.clearTimeoutFn ?? globalThis.clearTimeout;
  const random = options.random ?? Math.random;
  let socket = null, sessionId = null, layoutRevision = options.layoutRevision ?? 1;
  let layout = stableLayout(registry, layoutRevision), pending = null, lease = null;
  let timer = null, reconnectTimer = null, generation = 0, manualStop = true, reconnectAttempt = 0;
  let lastHeartbeat = 0, lastFrame = 0, lastAcceptedSeq = -1, acked = false, welcomed = false;
  let expectedOwnerEpoch = owner.epoch;
  let state = 'disconnected';
  const diagnostics = {
    protocol: TD_PROTOCOL, url, state, layoutId: layout.layoutId, count: registry.length,
    accepted: 0, rejected: 0, dropped: 0, lastAcceptedSeq: null, lastAppliedSeq: null,
    reason: 'not connected', lastHeartbeatAt: null,
  };
  function status(next, reason = null) {
    state = next; diagnostics.state = next; diagnostics.reason = reason;
    options.onStateChange?.({ ...diagnostics });
  }
  function later(fn, ms) { const handle = setTimer(fn, ms); handle?.unref?.(); return handle; }
  function clearTimers() { if (timer != null) clearTimer(timer); if (reconnectTimer != null) clearTimer(reconnectTimer); timer = reconnectTimer = null; }
  function send(message) { if (socket?.readyState === 1) socket.send(JSON.stringify(message)); }
  function release() { pending = null; lease?.release(); lease = null; }
  function setDeadline(kind, ms, token) {
    if (timer != null) clearTimer(timer);
    timer = later(() => {
      if (token !== generation || manualStop) return;
      release(); status('error', `${kind} timeout`);
      socket?.close();
    }, ms);
  }
  function monitor(token) {
    if (timer != null) clearTimer(timer);
    timer = later(() => {
      if (token !== generation || manualStop || !acked) return;
      const age = now() - lastHeartbeat;
      if (age > profile.heartbeatMs) { release(); status('stale', 'heartbeat timeout'); socket?.close(); return; }
      if (lastFrame && now() - lastFrame > profile.staleMs && state === 'live') status('stale', 'frame timeout');
      monitor(token);
    }, Math.min(profile.heartbeatMs, profile.staleMs));
  }
  function sendLayout(token) {
    acked = false; pending = null; lastAcceptedSeq = -1;
    release();
    send({ type: 'layout', sessionId, ...layout, coordinateSystem: 'metres-y-up' });
    status('syncing', 'waiting for layoutAck');
    setDeadline('layoutAck', profile.layoutAckMs, token);
  }
  function receive(event, token) {
    if (token !== generation || manualStop) return;
    if (typeof event.data !== 'string' || event.data.length > profile.maxPayloadBytes) { diagnostics.rejected++; return; }
    let msg;
    try { msg = JSON.parse(event.data); } catch { diagnostics.rejected++; return; }
    if (!msg || typeof msg !== 'object' || msg.sessionId !== sessionId) { diagnostics.rejected++; return; }
    if (msg.type === 'welcome' && !welcomed) {
      if (msg.acceptedProtocol !== TD_PROTOCOL || msg.frameMode !== 'full-rgb8') { status('error', 'protocol mismatch'); socket?.close(); return; }
      welcomed = true; lastHeartbeat = now(); reconnectAttempt = 0;
      sendLayout(token); return;
    }
    if (!welcomed) { diagnostics.rejected++; return; }
    if (msg.type === 'layoutAck') {
      if (acked || msg.layoutId !== layout.layoutId || msg.hash !== layout.hash || msg.acceptedCount !== registry.length) { diagnostics.rejected++; return; }
      if (owner.epoch !== expectedOwnerEpoch) { diagnostics.rejected++; return; }
      acked = true; lease = owner.claim('TD'); lastHeartbeat = now();
      status('static-ready'); monitor(token); return;
    }
    if (msg.type === 'heartbeat') {
      lastHeartbeat = now(); diagnostics.lastHeartbeatAt = lastHeartbeat;
      if (acked && msg.streamState === 'static' && state === 'stale') status('static-ready');
      return;
    }
    if (msg.type !== 'frame') return;
    if (!acked || !lease || owner.epoch !== lease.epoch || msg.layoutId !== layout.layoutId || msg.encoding !== 'rgb8' || !Number.isSafeInteger(msg.seq) || msg.seq < 0 || msg.seq <= lastAcceptedSeq) { diagnostics.rejected++; return; }
    let colors;
    try { colors = maskFrame(registry, msg.colors); } catch { diagnostics.rejected++; return; }
    if (pending) diagnostics.dropped++;
    pending = { seq: msg.seq, colors };
    lastAcceptedSeq = msg.seq; lastFrame = now(); lastHeartbeat = now();
    diagnostics.accepted++; diagnostics.lastAcceptedSeq = msg.seq;
    send({ type: 'frameAck', sessionId, layoutId: layout.layoutId, seq: msg.seq, stage: 'received' });
    status('live');
  }
  function connect() {
    manualStop = false; generation++; const token = generation;
    clearTimers(); release();
    socket?.close();
    sessionId = nextSession(); welcomed = false; acked = false; lastFrame = 0; lastAcceptedSeq = -1;
    expectedOwnerEpoch = owner.epoch;
    status('connecting', 'waiting for welcome');
    socket = new WebSocketImpl(url);
    socket.onopen = () => { if (token !== generation || manualStop) return; send({ type: 'hello', protocol: TD_PROTOCOL, sessionId, capabilities: ['layout', 'frame', 'heartbeat', 'stop-preview'], requestedFrameRate: 30 }); setDeadline('welcome', profile.handshakeMs, token); };
    socket.onmessage = event => receive(event, token);
    socket.onerror = () => { if (token === generation && !manualStop) status('error', 'socket error'); };
    socket.onclose = () => {
      if (token !== generation) return;
      if (timer != null) clearTimer(timer); timer = null;
      release(); acked = false; welcomed = false;
      if (manualStop) { status('disconnected'); return; }
      status('disconnected', 'socket closed');
      if (autoReconnect) {
        const delay = Math.min(profile.reconnectMaxMs, profile.reconnectBaseMs * 2 ** reconnectAttempt++) * (0.75 + 0.5 * random());
        reconnectTimer = later(connect, delay);
      }
    };
  }
  function disconnect() {
    manualStop = true; generation++; clearTimers(); release();
    const old = socket; socket = null; old?.close();
    status('disconnected');
  }
  return {
    get diagnostics() { return { ...diagnostics }; },
    get state() { return state; },
    connect, disconnect,
    stop() { send({ type: 'command', sessionId, commandId: nextSession(), command: 'stop-preview' }); disconnect(); },
    flush() {
      if (!pending || !lease) return false;
      const frame = pending; pending = null;
      if (!lease.submit(frame.colors)) return false;
      diagnostics.lastAppliedSeq = frame.seq; return true;
    },
    setLayout(nextRegistry, nextRevision = layoutRevision + 1) {
      if (!Array.isArray(nextRegistry) || !Number.isSafeInteger(nextRevision)) throw new Error('Invalid layout');
      const next = stableLayout(nextRegistry, nextRevision);
      if (next.hash === layout.hash) {
        owner.setRegistry(nextRegistry, { preserveOwner: true });
        registry = nextRegistry;
        diagnostics.count = registry.length;
        return false;
      }
      registry = nextRegistry; layoutRevision = nextRevision; layout = next;
      diagnostics.layoutId = layout.layoutId; diagnostics.count = registry.length;
      release(); owner.setRegistry(registry);
      expectedOwnerEpoch = owner.epoch;
      if (welcomed && socket?.readyState === 1) sendLayout(generation);
      return true;
    },
  };
}
