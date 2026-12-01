// Pure physical-pixel registry, deterministic preview effects, and the one runtime light owner.
const BLACK = Object.freeze([0, 0, 0]);
const DEFAULT_COLOR = Object.freeze([255, 220, 150]);
const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));

export function rgb8(value, fallback = DEFAULT_COLOR) {
  if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) {
    return [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16));
  }
  if (Array.isArray(value) && value.length === 3 && value.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) return [...value];
  return [...fallback];
}

export function compilePixelRegistry(project) {
  const result = [];
  const seen = new Set();
  const objects = Array.isArray(project?.objects) ? project.objects : [];
  for (const object of objects) {
    for (const strip of object.strips ?? []) {
      const stripId = strip.stripId ?? strip.id;
      if (!stripId) throw new Error('Strip needs a stable id');
      const pixels = new Map();
      for (const pixel of strip.pixels ?? []) {
        if (!Number.isInteger(pixel.address) || pixel.address < 1 || pixel.address > 100 || pixels.has(pixel.address)) throw new Error(`Invalid or duplicate address in ${stripId}`);
        pixels.set(pixel.address, pixel);
      }
      for (let address = 1; address <= 100; address++) {
        const id = `${stripId}:${address}`;
        if (seen.has(id)) throw new Error(`Duplicate physical pixel ${id}`);
        seen.add(id);
        const pixel = pixels.get(address);
        const pos = pixel?.position;
        const position = pos && [pos.x, pos.y, pos.z].every(Number.isFinite) ? { x: pos.x, y: pos.y, z: pos.z } : null;
        const status = pixel?.status ?? 'reserve';
        if (!['used', 'off', 'reserve'].includes(status)) throw new Error(`Invalid pixel status ${status}`);
        result.push(Object.freeze({
          id, kind: 'pixel', stripId, objectId: object.id, address,
          position, placementState: position ? 'authored' : 'unplaced', status,
          baseColor: rgb8(pixel?.color ?? strip.color ?? object.color),
          groups: [...new Set([...(object.groupIds ?? []), ...(strip.groupIds ?? []), ...(pixel?.groupIds ?? [])])],
        }));
      }
    }
  }
  for (const sign of project?.signs ?? []) {
    if (!sign?.id) throw new Error('Sign needs a stable id');
    const id = `sign-preview:${sign.id}`;
    if (seen.has(id)) throw new Error(`Duplicate sign preview ${id}`);
    seen.add(id);
    const p = sign.position;
    const position = p && [p.x, p.y, p.z].every(Number.isFinite) ? { x: p.x, y: p.y, z: p.z } : null;
    result.push(Object.freeze({ id, kind: 'sign-preview', signId: sign.id, objectId: sign.id,
      stripId: null, address: null, position, placementState: position ? 'authored' : 'unplaced',
      status: sign.status === 'off' ? 'off' : 'used', baseColor: rgb8(sign.color),
      groups: [...new Set(sign.groupIds ?? [])] }));
  }
  return Object.freeze(result);
}

export function maskFrame(registry, colors) {
  if (!Array.isArray(colors) || colors.length !== registry.length) throw new Error('Frame must cover every layout slot');
  return colors.map((color, index) => {
    if (!Array.isArray(color) || color.length !== 3 || !color.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) throw new Error(`Invalid RGB8 at ${index}`);
    return registry[index].status === 'used' && registry[index].position ? [...color] : [...BLACK];
  });
}

function hash01(value) {
  let h = 2166136261;
  for (const c of String(value)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

export function evaluateEffect(registry, effect = { type: 'static' }, timeMs = 0) {
  if (!Number.isFinite(timeMs)) throw new Error('Effect time must be finite');
  const t = Math.max(0, timeMs) / 1000;
  const speed = Number.isFinite(effect.speed) ? effect.speed : 1;
  const period = Math.max(0.001, Number.isFinite(effect.period) ? effect.period : 2);
  const wavelength = Math.max(0.001, Number.isFinite(effect.wavelength) ? effect.wavelength : 2);
  const origin = effect.origin ?? { x: 0, y: 0, z: 0 };
  const groups = [...new Set(registry.flatMap(p => p.groups))].sort();
  const colors = registry.map((pixel, index) => {
    let intensity = 1;
    const phase = hash01(`${effect.seed ?? 0}:${pixel.id}`) * Math.PI * 2;
    switch (effect.type ?? 'static') {
      case 'static': break;
      case 'order': {
        const progress = clamp(t * speed / period);
        intensity = index / Math.max(1, registry.length - 1) <= progress ? 1 : 0;
        break;
      }
      case 'breath': intensity = 0.5 + 0.5 * Math.sin((t * speed / period) * Math.PI * 2 + phase); break;
      case 'wave': intensity = pixel.position ? 0.5 + 0.5 * Math.sin((pixel.position.x / wavelength - t * speed / period) * Math.PI * 2 + phase) : 0; break;
      case 'pulse': {
        if (!pixel.position) { intensity = 0; break; }
        const d = Math.hypot(pixel.position.x - (origin.x ?? 0), pixel.position.y - (origin.y ?? 0), pixel.position.z - (origin.z ?? 0));
        const radius = (t * speed) % Math.max(wavelength, 0.001);
        intensity = Math.exp(-Math.pow((d - radius) / Math.max(0.05, wavelength * 0.15), 2));
        break;
      }
      case 'groups': {
        const group = pixel.groups[0];
        const groupIndex = group == null ? index % 2 : groups.indexOf(group);
        intensity = (groupIndex + Math.floor(t * speed / period)) % 2 === 0 ? 1 : 0;
        break;
      }
      default: throw new Error(`Unknown effect: ${effect.type}`);
    }
    return pixel.baseColor.map(channel => Math.round(channel * clamp(intensity)));
  });
  return maskFrame(registry, colors);
}

export function createLightOwner(initialRegistry) {
  let registry = initialRegistry;
  let name = 'static';
  let epoch = 0;
  let override = null;
  let frameRevision = 0;
  // A temporary renderer lease can preview a different layout. The live TD
  // lease keeps receiving its own physical layout while its output is hidden.
  let demo = null;
  const baseFrame = () => override ?? maskFrame(registry, registry.map(p => p.baseColor));
  return {
    get frameRevision() { return frameRevision; },
    get name() { return demo ? 'demo' : name; },
    get epoch() { return epoch; },
    getFrame() {
      if (!demo) return baseFrame().map(color => [...color]);
      const rgb = demo.bytes;
      return Array.from({length:rgb.length / 3}, (_,i) => [rgb[3*i], rgb[3*i+1], rgb[3*i+2]]);
    },
    getFrameBytes() { return demo ? demo.bytes.slice() : Uint8Array.from(baseFrame().flat()); },
    claimDemo(demoRegistry = registry) {
      const bytes = new Uint8Array(demoRegistry.length * 3);
      const masked = [];
      demoRegistry.forEach((pixel, i) => {
        if (pixel.status === 'used' && pixel.position) bytes.set(pixel.baseColor, i*3);
        else masked.push(i*3);
      });
      const preview = {bytes};
      demo = preview;
      frameRevision++;
      return {
        submit(rgb) {
          if (demo !== preview) return false;
          if (!(rgb instanceof Uint8Array) || rgb.length !== bytes.length) throw Error('Expected full demo RGB8 frame');
          bytes.set(rgb);
          for (const i of masked) bytes.fill(0, i, i+3);
          frameRevision++;
          return true;
        },
        release() {
          if (demo !== preview) return false;
          demo = null; frameRevision++;
          return true;
        },
      };
    },
    setRegistry(next, { preserveOwner = false } = {}) {
      if (!Array.isArray(next)) throw new Error('Invalid pixel registry');
      if (preserveOwner) {
        const sameLayout = next.length === registry.length && next.every((p, i) => {
          const old = registry[i];
          return p.id === old.id && p.kind === old.kind && p.status === old.status &&
            p.placementState === old.placementState && JSON.stringify(p.position) === JSON.stringify(old.position) &&
            JSON.stringify(p.groups) === JSON.stringify(old.groups);
        });
        if (!sameLayout) throw new Error('Cannot preserve light owner across layout change');
        frameRevision++;
        registry = next;
        return;
      }
      frameRevision++; registry = next; epoch++; name = 'static'; override = null; demo = null;
    },
    claim(nextName) {
      if (!['static', 'local-show', 'TD', 'game'].includes(nextName) || nextName === 'static') throw new Error('Invalid light owner');
      frameRevision++; epoch++; const leaseEpoch = epoch; name = nextName; override = null;
      return {
        epoch: leaseEpoch,
        submit(frame) {
          if (epoch !== leaseEpoch || name !== nextName) return false;
          override = frame === null ? null : maskFrame(registry, frame);
          if (!demo) frameRevision++;
          return true;
        },
        release() { if (epoch !== leaseEpoch || name !== nextName) return false; frameRevision++; epoch++; name = 'static'; override = null; return true; },
      };
    },
    stop() { frameRevision++; epoch++; name = 'static'; override = null; demo = null; },
  };
}
