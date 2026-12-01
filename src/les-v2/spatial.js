/** Logical spatial queries. No query depends on mesh visibility, LOD, or renderer residency. */
const EPS = 1e-7; // metres; distinct from walk capsule clearance and LED pitch.
const CELL = 4;
const radiusOf = proxy => {
  if (!proxy) return 0;
  let radius = Math.max(0, proxy.radius || 0, Math.hypot((proxy.width || 0) / 2, (proxy.depth || 0) / 2));
  if (proxy.shape === 'capsule' && proxy.a && proxy.b) {
    radius = Math.max(radius, Math.hypot(proxy.a[0], proxy.a[2]) + (proxy.radius || 0), Math.hypot(proxy.b[0], proxy.b[2]) + (proxy.radius || 0));
  }
  if (proxy.shape === 'compound') for (const part of proxy.parts || []) radius = Math.max(radius, radiusOf(part));
  if (proxy.offset) radius += Math.hypot(proxy.offset[0] || 0, proxy.offset[2] || 0);
  return radius;
};
const vertical = (a, b) => a[0] < b[1] - EPS && b[0] < a[1] - EPS;
const sq = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const point = value => Array.isArray(value) ? { x: value[0], z: value[1], y: value[2] ?? 0 } : value;
// Asset proxy endpoints/offsets are XYZ; polygon rings use the XZ decoder above.
const proxyPoint = value => Array.isArray(value) ? { x: value[0], y: value[1] ?? 0, z: value[2] ?? 0 } : value;

function shapes(item) {
  const proxy = item.proxy || {}, scale = item.scale ?? 1, angle = item.rotation ?? 0;
  const c = Math.cos(angle), s = Math.sin(angle);
  const transform = value => {
    const p = proxyPoint(value);
    return { x: item.x + scale * (c * p.x + s * p.z),
      y: (item.y ?? 0) + scale * (p.y ?? 0), z: item.z + scale * (-s * p.x + c * p.z) };
  };
  return (proxy.shape === 'compound' ? proxy.parts || [] : [proxy]).map(part => {
    const flags = { blocksWalk: part.blocksWalk ?? proxy.blocksWalk,
      blocksPlacementFor: part.blocksPlacementFor ?? proxy.blocksPlacementFor,
      blocksCable: part.blocksCable ?? proxy.blocksCable,
      occludesLight: part.occludesLight ?? proxy.occludesLight };
    if (part.shape === 'capsule') {
      const a = transform(part.a), b = transform(part.b), radius = (part.radius || 0) * scale;
      return { kind: 'capsule', a, b, radius, span: [Math.min(a.y, b.y) - radius, Math.max(a.y, b.y) + radius], ...flags };
    }
    const center = transform(part.offset || [0, 0, 0]);
    const minY = (item.y ?? 0) + (part.minY ?? (part.offset?.[1] ?? 0)) * scale;
    const maxY = (item.y ?? 0) + (part.maxY ?? ((part.offset?.[1] ?? 0) + (part.height ?? proxy.height ?? 0))) * scale;
    if (part.shape === 'box') return { kind: 'box', center, angle: angle + (part.rotation || 0),
      halfWidth: (part.width || 0) * scale / 2, halfDepth: (part.depth || 0) * scale / 2, span: [minY, maxY], ...flags };
    return { kind: 'circle', center, radius: (part.radius ?? proxy.radius ?? 0) * scale, span: [minY, maxY], ...flags };
  });
}

function boxPointDistance(p, box) {
  const dx = p.x - box.center.x, dz = p.z - box.center.z, c = Math.cos(box.angle), s = Math.sin(box.angle);
  const lx = c * dx - s * dz, lz = s * dx + c * dz;
  const cx = Math.max(-box.halfWidth, Math.min(box.halfWidth, lx));
  const cz = Math.max(-box.halfDepth, Math.min(box.halfDepth, lz));
  return Math.hypot(lx - cx, lz - cz);
}
function boxCorners(box) {
  const c = Math.cos(box.angle), s = Math.sin(box.angle);
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) => ({
    x: box.center.x + c * u * box.halfWidth + s * v * box.halfDepth,
    z: box.center.z - s * u * box.halfWidth + c * v * box.halfDepth,
  }));
}
function segmentPair(a,b,c,d) {
  const u = { x:b.x-a.x,z:b.z-a.z }, v={x:d.x-c.x,z:d.z-c.z}, w={x:a.x-c.x,z:a.z-c.z};
  const aa=u.x*u.x+u.z*u.z, bb=u.x*v.x+u.z*v.z, cc=v.x*v.x+v.z*v.z;
  const dd=u.x*w.x+u.z*w.z, ee=v.x*w.x+v.z*w.z, det=aa*cc-bb*bb;
  let t=det>EPS?Math.max(0,Math.min(1,(bb*ee-cc*dd)/det)):0;
  let q=cc>EPS?Math.max(0,Math.min(1,(bb*t+ee)/cc)):0;
  t=aa>EPS?Math.max(0,Math.min(1,(bb*q-dd)/aa)):0;
  const pa={x:a.x+t*u.x,z:a.z+t*u.z},pb={x:c.x+q*v.x,z:c.z+q*v.z};
  return { distance:Math.hypot(pa.x-pb.x,pa.z-pb.z),t,q };
}
function segmentBox(a,b,box) {
  if (boxPointDistance(a,box)<=EPS) return {distance:0,t:0};
  if (boxPointDistance(b,box)<=EPS) return {distance:0,t:1};
  const corners=boxCorners(box);let best={distance:Infinity,t:0};
  for(let i=0;i<4;i++){const candidate=segmentPair(a,b,corners[i],corners[(i+1)%4]);if(candidate.distance<best.distance)best=candidate;}
  return best;
}
function overlapFootprints(a,b) {
  if(a.kind==='circle'&&b.kind==='circle')return Math.hypot(a.center.x-b.center.x,a.center.z-b.center.z)<a.radius+b.radius-EPS;
  if(a.kind==='circle'&&b.kind==='capsule')return Math.sqrt(sq(a.center,closestOnSegment(a.center,b.a,b.b)))<a.radius+b.radius-EPS;
  if(a.kind==='capsule'&&b.kind==='circle')return overlapFootprints(b,a);
  if(a.kind==='circle'&&b.kind==='box'){
    const distance=boxPointDistance(a.center,b);
    return a.radius<=EPS ? distance<=EPS : distance<a.radius-EPS;
  }
  if(a.kind==='box'&&b.kind==='circle')return overlapFootprints(b,a);
  if(a.kind==='capsule'&&b.kind==='capsule')return segmentPair(a.a,a.b,b.a,b.b).distance<a.radius+b.radius-EPS;
  if(a.kind==='capsule'&&b.kind==='box')return segmentBox(a.a,a.b,b).distance<a.radius-EPS;
  if(a.kind==='box'&&b.kind==='capsule')return overlapFootprints(b,a);
  const ac=boxCorners(a),bc=boxCorners(b);
  for(const corners of [ac,bc])for(let i=0;i<4;i++){
    const p=corners[i],q=corners[(i+1)%4],axis={x:-(q.z-p.z),z:q.x-p.x};
    const ar=ac.map(v=>v.x*axis.x+v.z*axis.z),br=bc.map(v=>v.x*axis.x+v.z*axis.z);
    if(Math.max(...ar)<Math.min(...br)+EPS||Math.max(...br)<Math.min(...ar)+EPS)return false;
  }
  return true;
}
function shapeIntersectsZone(shape,zone) {
  if(shape.kind==='circle')return inZoneFootprint(shape.center,shape.radius,zone);
  if(shape.kind==='capsule')return segmentHitsZone(shape.a,shape.b,zone,shape.radius);
  const corners=boxCorners(shape);
  if(corners.some(p=>inZoneFootprint(p,0,zone)))return true;
  if(zone.polygon.some(p=>boxPointDistance(point(p),shape)<=EPS))return true;
  for(let i=0;i<4;i++)for(let j=0;j<zone.polygon.length;j++)if(segmentsIntersect(corners[i],corners[(i+1)%4],point(zone.polygon[j]),point(zone.polygon[(j+1)%zone.polygon.length])))return true;
  return false;
}

function closestOnSegment(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return { x: a.x + t * dx, z: a.z + t * dz, y: (a.y ?? 0) + t * ((b.y ?? 0) - (a.y ?? 0)), t };
}
const cross = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
function segmentsIntersect(a, b, c, d) {
  const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
  if (Math.abs(abC) < EPS && Math.abs(abD) < EPS && Math.abs(cdA) < EPS && Math.abs(cdB) < EPS) {
    return Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x)) <= Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x)) + EPS &&
      Math.max(Math.min(a.z, b.z), Math.min(c.z, d.z)) <= Math.min(Math.max(a.z, b.z), Math.max(c.z, d.z)) + EPS;
  }
  return abC * abD <= EPS && cdA * cdB <= EPS;
}
function inRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = point(ring[i]), b = point(ring[j]);
    if (Math.hypot(p.x - closestOnSegment(p, a, b).x, p.z - closestOnSegment(p, a, b).z) <= EPS) return true;
    if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}
function intersectsRingCircle(p, radius, ring) {
  if (inRing(p, ring)) return true;
  for (let i = 0; i < ring.length; i++) {
    const nearest = closestOnSegment(p, point(ring[i]), point(ring[(i + 1) % ring.length]));
    if (sq(p, nearest) < (radius - EPS) ** 2) return true;
  }
  return false;
}
function inZoneFootprint(p, radius, zone) {
  if (!intersectsRingCircle(p, radius, zone.polygon)) return false;
  // A hole only clears a footprint wholly contained inside it.
  for (const hole of zone.holes || []) {
    if (!inRing(p, hole)) continue;
    let clear = true;
    for (let i = 0; i < hole.length; i++) {
      if (sq(p, closestOnSegment(p, point(hole[i]), point(hole[(i + 1) % hole.length]))) < (radius + EPS) ** 2) { clear = false; break; }
    }
    if (clear) return false;
  }
  return true;
}
const zoneRange = zone => [zone.minY ?? -Infinity, zone.maxY ?? Infinity];
const hasPlacementFlag = (entity, category) => entity.blocksPlacementFor === true || (Array.isArray(entity.blocksPlacementFor) && (entity.blocksPlacementFor.includes(category) || entity.blocksPlacementFor.includes('*')));
const result = (blockers, revision) => ({ ok: blockers.length === 0, blockers, reasons: blockers.map(({ id, reason, kind }) => ({ id, reason, kind })), revision });

function checkRing(ring) {
  if (!Array.isArray(ring) || ring.length < 3 || ring.some(p => !Number.isFinite(point(p).x) || !Number.isFinite(point(p).z))) return 'invalid-polygon';
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = point(ring[i]), b = point(ring[(i + 1) % ring.length]);
    if (sq(a, b) <= EPS * EPS) return 'duplicate-vertex';
    area += a.x * b.z - b.x * a.z;
    for (let j = i + 1; j < ring.length; j++) {
      if (j === i + 1 || i === 0 && j === ring.length - 1) continue;
      if (segmentsIntersect(a, b, point(ring[j]), point(ring[(j + 1) % ring.length]))) return 'self-intersection';
    }
  }
  return Math.abs(area) <= EPS ? 'degenerate-polygon' : null;
}

export function validateZone(zone) {
  if (!zone?.id) return { ok: false, reason: 'missing-id' };
  const outerError = checkRing(zone.polygon);
  if (outerError) return { ok: false, reason: outerError };
  if ((zone.minY ?? -Infinity) >= (zone.maxY ?? Infinity)) return { ok: false, reason: 'invalid-height' };
  for (const hole of zone.holes || []) {
    const error = checkRing(hole);
    if (error) return { ok: false, reason: error };
    if (!hole.every(p => inRing(point(p), zone.polygon))) return { ok: false, reason: 'hole-outside' };
    for (let i = 0; i < hole.length; i++) for (let j = 0; j < zone.polygon.length; j++) {
      if (segmentsIntersect(point(hole[i]), point(hole[(i + 1) % hole.length]), point(zone.polygon[j]), point(zone.polygon[(j + 1) % zone.polygon.length]))) return { ok: false, reason: 'hole-touches-boundary' };
    }
  }
  return { ok: true };
}

/** Build one immutable-revision logical snapshot. Call again after transforms, zones, or proxies change. */
export function createSpatialIndex({ objects = [], zones = [], terrainSampler = () => 0, isKnown, knownBounds, revision = 0, cellSize = CELL } = {}) {
  if (!Number.isFinite(cellSize) || cellSize <= 0) throw new RangeError('Invalid spatial cell size');
  const cells = new Map(), unbounded = [], byId = new Map(), shapeCache = new Map();
  for (const object of objects) {
    if (!object?.id || !Number.isFinite(object.x) || !Number.isFinite(object.z)) continue;
    byId.set(object.id, object); shapeCache.set(object.id, shapes(object));
    const r = radiusOf(object.proxy) * (object.scale ?? 1);
    for (let i = Math.floor((object.x - r) / cellSize); i <= Math.floor((object.x + r) / cellSize); i++) {
      for (let j = Math.floor((object.z - r) / cellSize); j <= Math.floor((object.z + r) / cellSize); j++) {
        const cell = `${i},${j}`;
        if (!cells.has(cell)) cells.set(cell, []);
        cells.get(cell).push(object);
      }
    }
  }
  for (const zone of zones) if (!validateZone(zone).ok) unbounded.push({ id: zone.id, reason: 'invalid-zone' });
  const known = isKnown || (knownBounds ? (x,z,r=0) => x-r >= knownBounds.minX && x+r < knownBounds.maxX && z-r >= knownBounds.minZ && z+r < knownBounds.maxZ : () => true);
  return { objects, zones: zones.filter(zone => validateZone(zone).ok), invalidZones: unbounded, terrainSampler, isKnown: known, knownBounds, revision, cells, byId, shapeCache, cellSize };
}

function nearby(index, p, r) {
  const {cellSize} = index;
  const found = new Map();
  for (let i = Math.floor((p.x - r) / cellSize); i <= Math.floor((p.x + r) / cellSize); i++) {
    for (let j = Math.floor((p.z - r) / cellSize); j <= Math.floor((p.z + r) / cellSize); j++) {
      for (const object of index.cells.get(`${i},${j}`) || []) found.set(object.id, object);
    }
  }
  return [...found.values()];
}
const blocker = (entity, kind, reason) => ({ id: entity.id, kind, reason });
const sorted = blockers => blockers.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function queryPlacement(index, candidate, { category = 'nature', ignoreIds = [] } = {}) {
  const r = radiusOf(candidate.proxy) * (candidate.scale ?? 1), candidateShapes = shapes(candidate), ignored = new Set(ignoreIds);
  const blockers = [];
  if (!index.isKnown(candidate.x, candidate.z, r)) blockers.push({ id: 'unknown-sector', kind: 'world', reason: 'unknown-sector' });
  for (const object of nearby(index, candidate, r)) {
    if (object.id === candidate.id || ignored.has(object.id)) continue;
    if (candidateShapes.some(a => index.shapeCache.get(object.id).some(b => hasPlacementFlag(b, category) && vertical(a.span, b.span) && overlapFootprints(a, b)))) blockers.push(blocker(object, 'object', 'placement-volume'));
  }
  for (const zone of index.zones) {
    if (hasPlacementFlag(zone, category) && candidateShapes.some(shape => vertical(shape.span, zoneRange(zone)) && shapeIntersectsZone(shape,zone))) blockers.push(blocker(zone, 'zone', 'placement-zone'));
  }
  return result(sorted(blockers), index.revision);
}

export function queryWalk(index, position, { radius = 0.25, height = 1.7 } = {}) {
  const p = point(position), span = [p.y ?? 0, (p.y ?? 0) + height], blockers = [];
  const walker = { kind: 'circle', center: p, radius, span };
  if (!index.isKnown(p.x, p.z, radius)) blockers.push({ id: 'unknown-sector', kind: 'world', reason: 'unknown-sector' });
  for (const object of nearby(index, p, radius)) {
    if (index.shapeCache.get(object.id).some(shape => shape.blocksWalk && vertical(span, shape.span) && overlapFootprints(walker, shape))) blockers.push(blocker(object, 'object', 'walk-volume'));
  }
  for (const zone of index.zones) {
    if (zone.blocksWalk && vertical(span, zoneRange(zone)) && inZoneFootprint(p, radius, zone)) blockers.push(blocker(zone, 'zone', 'walk-zone'));
  }
  return result(sorted(blockers), index.revision);
}

function segmentHitsShape(a, b, shape, radius) {
  let hit;
  if (shape.kind === 'circle') {
    const near = closestOnSegment(shape.center, a, b);
    hit = { distance: Math.sqrt(sq(shape.center, near)), t: near.t, reach: shape.radius + radius };
  } else if (shape.kind === 'capsule') {
    hit = segmentPair(a, b, shape.a, shape.b); hit.reach = shape.radius + radius;
  } else {
    hit = segmentBox(a, b, shape); hit.reach = radius;
  }
  if (hit.distance > hit.reach + EPS) return false;
  const y = (a.y ?? 0) + hit.t * ((b.y ?? 0) - (a.y ?? 0));
  const margin = radius + Math.abs((b.y ?? 0) - (a.y ?? 0)) * Math.min(1, hit.reach / (Math.hypot(b.x - a.x, b.z - a.z) || 1));
  return y + margin >= shape.span[0] - EPS && y - margin <= shape.span[1] + EPS;
}
function querySegment(index, segment, flag, radius = 0) {
  const [a, b] = segment.map(point), mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const reach = Math.hypot(a.x - b.x, a.z - b.z) / 2 + radius;
  const blockers = nearby(index, mid, reach).filter(object => index.shapeCache.get(object.id).some(shape => shape[flag] && segmentHitsShape(a, b, shape, radius))).map(object => blocker(object, 'object', flag));
  return result(sorted(blockers), index.revision);
}

function edgeParameter(a, b, c, d) {
  const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z;
  const denominator = rx * sz - rz * sx;
  if (Math.abs(denominator) < EPS) return null;
  const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / denominator;
  const u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / denominator;
  return t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS ? Math.max(0, Math.min(1, t)) : null;
}

function segmentHitsZone(a, b, zone, radius) {
  const parameters = [0, 1];
  for (const ring of [zone.polygon, ...(zone.holes || [])]) {
    for (let i = 0; i < ring.length; i++) {
      const from = point(ring[i]), to = point(ring[(i + 1) % ring.length]);
      const t = edgeParameter(a, b, from, to);
      if (t !== null) parameters.push(t);
      const near = segmentPair(a, b, from, to);
      if (near.distance <= radius + EPS) parameters.push(near.t);
    }
  }
  parameters.sort((x, y) => x - y);
  const samples = [...parameters];
  for (let i = 0; i < parameters.length - 1; i++) samples.push((parameters[i] + parameters[i + 1]) / 2);
  for (const t of samples) {
    const p = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: a.z + t * (b.z - a.z) };
    if (p.y + radius >= (zone.minY ?? -Infinity) - EPS && p.y - radius <= (zone.maxY ?? Infinity) + EPS && inZoneFootprint(p, radius, zone)) return true;
  }
  return false;
}

/** Every route segment is checked; no route means unknown, not clear. */
export function queryCable(index, route, { radius = 0, maxLength = Infinity } = {}) {
  const points = Array.isArray(route) ? route : route?.points;
  if (!points || points.length < 2 || points.some(p => !p || !Number.isFinite(point(p).x) || !Number.isFinite(point(p).z) || !Number.isFinite(point(p).y))) return { status: 'unknown', ok: false, blockers: [], reasons: [{ reason: 'route-unknown' }], revision: index.revision };
  let length = 0, unknown = false; const blockers = new Map();
  for (let i = 1; i < points.length; i++) {
    const a = point(points[i - 1]), b = point(points[i]);
    const horizontal = Math.hypot(a.x-b.x,a.z-b.z);
    length += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    // The streamer exposes loaded sectors through isKnown; sample along the
    // whole segment so a route cannot jump across an unloaded chunk.
    const samples = Math.max(1,Math.ceil(horizontal/0.5));
    for(let j=0;j<=samples;j++){
      const t=j/samples;
      if(!index.isKnown(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,radius)){unknown=true;break;}
    }
    for (const hit of querySegment(index, [a, b], 'blocksCable', radius).blockers) blockers.set(hit.id, hit);
    for (const zone of index.zones) if (zone.blocksCable && segmentHitsZone(a, b, zone, radius)) blockers.set(zone.id, blocker(zone, 'zone', 'cable-zone'));
  }
  if (length > maxLength + EPS) blockers.set('length', { id: 'length', kind: 'cable', reason: 'over-length' });
  if(unknown){
    blockers.set('unknown-sector',{id:'unknown-sector',kind:'world',reason:'unknown-sector'});
    return { ...result(sorted([...blockers.values()]),index.revision), status:'unknown',length };
  }
  return { ...result(sorted([...blockers.values()]), index.revision), status: blockers.size ? 'blocked' : 'clear', length };
}

export function queryLightOccluders(index, segment) { return querySegment(index, segment, 'occludesLight'); }

function contactNormal(index, position, blockerId, height) {
  const object = index.byId.get(blockerId);
  if (!object) return null;
  let best = null, distance = Infinity;
  for (const shape of index.shapeCache.get(object.id)) {
    if (!shape.blocksWalk || !vertical([position.y, position.y + height], shape.span)) continue;
    let nx = 0, nz = 0, d;
    if (shape.kind === 'circle' || shape.kind === 'capsule') {
      const nearest = shape.kind === 'circle' ? shape.center : closestOnSegment(position, shape.a, shape.b);
      nx = position.x - nearest.x; nz = position.z - nearest.z; d = Math.hypot(nx, nz);
    } else {
      const dx = position.x - shape.center.x, dz = position.z - shape.center.z, c = Math.cos(shape.angle), s = Math.sin(shape.angle);
      const lx = c * dx - s * dz, lz = s * dx + c * dz;
      const px = lx - Math.max(-shape.halfWidth, Math.min(shape.halfWidth, lx));
      const pz = lz - Math.max(-shape.halfDepth, Math.min(shape.halfDepth, lz));
      let localX = px, localZ = pz;
      if (Math.hypot(px, pz) < EPS) {
        const sideX = shape.halfWidth - Math.abs(lx), sideZ = shape.halfDepth - Math.abs(lz);
        localX = sideX < sideZ ? Math.sign(lx || 1) : 0;
        localZ = sideX < sideZ ? 0 : Math.sign(lz || 1);
      }
      nx = c * localX + s * localZ; nz = -s * localX + c * localZ; d = Math.hypot(px, pz);
    }
    if (d < distance && Math.hypot(nx, nz) > EPS) { distance = d; const length = Math.hypot(nx, nz); best = { x: nx / length, z: nz / length }; }
  }
  return best;
}

/** Bounded substeps sweep the capsule; blocked axis attempts may slide along the other. */
const WALK_SLOPE_RATIO = Math.tan(35 * Math.PI / 180);
const supportOffsets = Array.from({length: 8}, (_, i) => {
  const angle = i * Math.PI / 4;
  return [Math.cos(angle), Math.sin(angle)];
});

function groundHeight(index, x, z) {
  const sample = index.terrainSampler(x, z);
  return typeof sample === 'number' ? sample : sample?.height ?? NaN;
}

export function moveKinematic(index, start, delta, { radius = 0.25, height = 1.7, maxStep = 0.1, maxDistance = 10 } = {}) {
  const beginning = point(start);
  const distance = Math.hypot(delta.x || 0, delta.z || 0);
  const boundedDistance = Math.min(distance, maxDistance);
  const factor = distance ? boundedDistance / distance : 0;
  const dx = (delta.x || 0) * factor, dz = (delta.z || 0) * factor;
  const steps = Math.max(1, Math.ceil(boundedDistance / Math.max(0.01, Math.min(maxStep, radius / 2))));
  let p = { x: beginning.x, y: beginning.y ?? 0, z: beginning.z }, blocked = false;
  const blockers = new Map();
  const passable = candidate => {
    const y = groundHeight(index, candidate.x, candidate.z);
    const horizontal = Math.hypot(candidate.x - p.x, candidate.z - p.z);
    if (!Number.isFinite(y) || y - p.y > 0.15 + EPS || Math.abs(y - p.y) > horizontal * WALK_SLOPE_RATIO + EPS) return { ok: false, blockers: [{ id: 'terrain', kind: 'world', reason: 'slope-or-step' }] };
    candidate.y = y;
    return queryWalk(index, candidate, { radius, height });
  };
  for (let i = 0; i < steps; i++) {
    const next = { ...p, x: p.x + dx / steps, z: p.z + dz / steps };
    const hit = passable(next);
    if (hit.ok) { p = next; continue; }
    blocked = true; for (const entry of hit.blockers) blockers.set(entry.id, entry);
    const normal = hit.blockers.map(entry => contactNormal(index, next, entry.id, height)).find(Boolean);
    if (normal) {
      const vx = dx / steps, vz = dz / steps, inward = Math.min(0, vx * normal.x + vz * normal.z);
      const slide = { ...p, x: p.x + vx - inward * normal.x, z: p.z + vz - inward * normal.z };
      if (passable(slide).ok) { p = slide; continue; }
    }
    const alongX = { ...p, x: next.x }, alongZ = { ...p, z: next.z };
    if (passable(alongX).ok) p = alongX;
    else if (passable(alongZ).ok) p = alongZ;
  }
  return { position: p, blocked, blockers: sorted([...blockers.values()]), revision: index.revision };
}

export function findSpawn(index, requested, { radius = 0.25, height = 1.7, maxRadius = 3, step = 0.25 } = {}) {
  const initial = point(requested);
  const sample = (x, z) => {
    const y = groundHeight(index, x, z);
    if (!Number.isFinite(y)) return null;
    for (const [dx, dz] of supportOffsets) {
      const edge = groundHeight(index, x + radius * dx, z + radius * dz);
      if (!Number.isFinite(edge) || Math.abs(edge - y) > radius * WALK_SLOPE_RATIO + EPS) return null;
    }
    const position = { x, y, z };
    return queryWalk(index, position, { radius, height }).ok ? position : null;
  };
  const direct = sample(initial.x, initial.z);
  if (direct) return { ok: true, position: direct, relocated: false, revision: index.revision };
  for (let r = step; r <= maxRadius + EPS; r += step) {
    const count = Math.max(8, Math.ceil(2 * Math.PI * r / step));
    for (let n = 0; n < count; n++) {
      const angle = 2 * Math.PI * n / count;
      const position = sample(initial.x + r * Math.cos(angle), initial.z + r * Math.sin(angle));
      if (position) return { ok: true, position, relocated: true, revision: index.revision };
    }
  }
  return { ok: false, position: null, reason: 'no-safe-spawn', revision: index.revision };
}
