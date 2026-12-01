// Canonical v2 document boundary. Coordinates are metres, Y is vertical.
import { validateDocument as validateLegacyDocument } from '../editor-next/storage.js';
import { geometry as legacyGeometry, pointStatus as legacyPointStatus } from '../editor-next/geometry.js';
import { validateZone } from './spatial.js';
const STATUSES = new Set(['used', 'off', 'reserve']);
const TYPES = new Set(['line', 'shape', 'sign', 'tree', 'rock', 'path', 'zone', 'power']);
const LIGHT_TYPES = new Set(['line', 'shape', 'sign']);
const STRIP_REQUIRED_TYPES = new Set(['line', 'shape']);
const LENGTH_EPSILON = 1e-8; // Numerical noise only; much smaller than a millimetre.
const clone = value => structuredClone(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = Number.isFinite;
const xyz = point => record(point) && finite(point.x) && finite(point.y) && finite(point.z);
const xz = point => record(point) && finite(point.x) && finite(point.z);
const LEGACY_ORIGIN = { x: 525, y: 282.5 };
const LEGACY_UNIT = 75;
const legacyXZ = (x, y) => ({ x: (x - LEGACY_ORIGIN.x) / LEGACY_UNIT,
  z: (y - LEGACY_ORIGIN.y) / LEGACY_UNIT });
const id = prefix => `${prefix}-${globalThis.crypto.randomUUID()}`;
const metres = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function createLightObject(type, options = {}) {
  if (!LIGHT_TYPES.has(type)) throw new Error(`Unsupported light object: ${type}`);
  const count = options.stripCount ?? (type === 'sign' ? 0 : 1);
  if (!Number.isInteger(count) || count < (type === 'sign' ? 0 : 1) || count > 15)
    throw new Error('Invalid stripCount');
  const connectionLengthMetres = options.connectionLengthMetres ?? .3;
  if (!finite(connectionLengthMetres) || connectionLengthMetres < .2 || connectionLengthMetres > .35)
    throw new Error('Connection length must be 0.20–0.35 metres');
  const objectId = options.id ?? id(type);
  const strips = Array.from({ length: count }, (_, index) => ({
    id: `${objectId}:strip:${index}`,
    connectionLengthMetres,
    lengthSource: options.lengthSource ?? 'project-nominal',
    pixels: Array.from({ length: 100 }, (_, i) => ({ address: i + 1, position: null, status: 'reserve' })),
  }));
  return {
    id: objectId, type, name: options.name ?? ({ line: 'Линия', shape: 'Фигура', sign: 'Знак' })[type],
    position: options.position === undefined
      ? (type === 'sign' ? null : { x: 0, y: 0, z: 0 }) : clone(options.position),
    layoutMode: 'frozen', strips,
    ...(type === 'sign' ? { physicalPixelMap: options.physicalPixelMap ?? null,
      hostRefs: clone(options.hostRefs ?? []), displaySizeMetres: options.displaySizeMetres ?? .4,
      productSizeMetres: options.productSizeMetres ?? .25 } : {}),
  };
}

export function createSign(options = {}) {
  return { id: options.id ?? id('sign'), name: options.name ?? 'Знак',
    shape: options.shape ?? 'cross', color: options.color ?? '#ffffff',
    position: options.position === undefined ? null : clone(options.position),
    displayPosition: options.displayPosition === undefined ? null : clone(options.displayPosition),
    hostRefs: clone(options.hostRefs ?? []), physicalPixelMap: options.physicalPixelMap ?? null,
    displaySizeMetres: options.displaySizeMetres ?? .4,
    productSizeMetres: options.productSizeMetres ?? .25 };
}

export function createProject(options = {}) {
  const seed = options.seed ?? options.world?.seed ?? id('seed');
  return {
    format: 'les-project', schemaVersion: 2, id: options.id ?? id('project'),
    name: options.name ?? 'Новый проект', seed,
    documentRevision: 0, layoutRevision: 0, showRevision: 0,
    coordinateSystem: { unit: 'm', up: 'Y', planAxes: ['X', 'Z'] },
    objects: clone(options.objects ?? []), zones: clone(options.zones ?? []), paths: clone(options.paths ?? []),
    signs: clone(options.signs ?? []), powerSources: clone(options.powerSources ?? []),
    objectGroups: clone(options.objectGroups ?? []),
    site: clone(options.site ?? null),
    world: clone({ generatorVersion: 'v2-1', regions: [], overrides: {}, ...options.world, seed }),
  };
}

function routeFor(strip, address) {
  const route = strip.connectionRoutes?.[address];
  if (route === undefined) return null;
  if (!record(route) || !Array.isArray(route.points) || route.points.length < 2 ||
      route.points.some(point => !xyz(point)) ||
      !finite(route.allowanceMetres ?? 0) || (route.allowanceMetres ?? 0) < 0)
    return { error: 'invalid-route' };
  return route;
}

export function validateStrip(strip) {
  const errors = [];
  if (!record(strip) || typeof strip.id !== 'string' || !strip.id) errors.push('Invalid strip ID');
  if (!finite(strip?.connectionLengthMetres) || strip.connectionLengthMetres < .2 || strip.connectionLengthMetres > .35)
    errors.push('Connection length must be 0.20–0.35 metres');
  if (!Array.isArray(strip?.pixels) || strip.pixels.length !== 100) errors.push('A strip must contain 100 addresses');
  const pixels = Array.isArray(strip?.pixels) ? strip.pixels : [];
  for (let i = 0; i < pixels.length; i++) {
    const pixel = pixels[i];
    if (!record(pixel) || pixel.address !== i + 1 || !STATUSES.has(pixel.status) ||
        !(pixel.position === null || xyz(pixel.position))) errors.push(`Invalid pixel at address ${i + 1}`);
    if (record(pixel) && pixel.positionSource !== undefined &&
        !['authored', 'unplaced', 'legacy-illustrative'].includes(pixel.positionSource))
      errors.push(`Invalid position source at address ${i + 1}`);
    if (record(pixel) && ((pixel.positionSource === 'authored' && !xyz(pixel.position)) ||
        (['unplaced', 'legacy-illustrative'].includes(pixel.positionSource) && pixel.position !== null)))
      errors.push(`Position does not match its source at address ${i + 1}`);
    if (record(pixel) && pixel.displayPosition !== undefined &&
        !(record(pixel.displayPosition) && finite(pixel.displayPosition.x) && finite(pixel.displayPosition.z)))
      errors.push(`Invalid display position at address ${i + 1}`);
  }
  if (strip?.connectionRoutes !== undefined && (!record(strip.connectionRoutes) ||
      Object.keys(strip.connectionRoutes).some(key => !/^(?:[1-9]|[1-9]\d)$/.test(key) || Number(key) > 99)))
    errors.push('Invalid connection routes');
  const connections = [];
  const summary = { total: 99, exceeded: 0, unknown: 0, distancePossible: 0,
    routeLengthPossible: 0, reserveAddresses: pixels.filter(p => p?.status === 'reserve').length,
    offAddresses: pixels.filter(p => p?.status === 'off').length,
    estimatedUnusedMetres: 0, estimatedLinks: 0 };
  for (let address = 1; address <= 99; address++) {
    const a = pixels[address - 1]?.position, b = pixels[address]?.position;
    const connection = { from: address, to: address + 1, status: 'unknown', chordMetres: null,
      routeLengthMetres: null, estimatedUnusedMetres: null };
    const route = routeFor(strip ?? {}, address);
    if (route?.error) errors.push(`Invalid route at connection ${address}`);
    if (xyz(a) && xyz(b) && finite(strip?.connectionLengthMetres)) {
      const chord = metres(a, b);
      connection.chordMetres = chord;
      connection.estimatedUnusedMetres = Math.max(0, strip.connectionLengthMetres - chord);
      summary.estimatedUnusedMetres += connection.estimatedUnusedMetres;
      summary.estimatedLinks++;
      if (chord > strip.connectionLengthMetres + LENGTH_EPSILON) connection.status = 'exceeded';
      else if (route && !route.error) {
        const endsMatch = metres(route.points[0], a) <= LENGTH_EPSILON &&
          metres(route.points.at(-1), b) <= LENGTH_EPSILON;
        if (!endsMatch) errors.push(`Route endpoints differ at connection ${address}`);
        else {
          const routeLength = route.points.slice(1).reduce((total, point, i) => total + metres(point, route.points[i]), 0)
            + (route.allowanceMetres ?? 0);
          connection.routeLengthMetres = routeLength;
          connection.status = routeLength > strip.connectionLengthMetres + LENGTH_EPSILON
            ? 'exceeded' : 'route-length-possible';
        }
      } else connection.status = 'distance-possible';
    }
    if (connection.status === 'exceeded') summary.exceeded++;
    else if (connection.status === 'distance-possible') summary.distancePossible++;
    else if (connection.status === 'route-length-possible') summary.routeLengthPossible++;
    else summary.unknown++;
    connections.push(connection);
  }
  return { valid: errors.length === 0, errors, connections, summary };
}

export function validateProject(project) {
  const errors = [];
  if (!record(project) || project.format !== 'les-project' || project.schemaVersion !== 2)
    errors.push('Unsupported project format');
  if (typeof project?.id !== 'string' || !project.id || typeof project?.name !== 'string' ||
      typeof project?.seed !== 'string') errors.push('Invalid project identity');
  for (const key of ['documentRevision', 'layoutRevision', 'showRevision'])
    if (!Number.isSafeInteger(project?.[key]) || project[key] < 0) errors.push(`Invalid ${key}`);
  if (project?.coordinateSystem?.unit !== 'm' || project.coordinateSystem.up !== 'Y' ||
      JSON.stringify(project.coordinateSystem.planAxes) !== '["X","Z"]') errors.push('Invalid coordinate system');
  if (!Array.isArray(project?.objects) || !Array.isArray(project?.zones) || !Array.isArray(project?.paths) ||
      !Array.isArray(project?.signs) || !Array.isArray(project?.powerSources) ||
      !Array.isArray(project?.objectGroups) ||
      !record(project?.world) || project.world.seed !== project.seed)
    errors.push('Invalid project collections or world seed');
  if (project?.site !== null && project?.site !== undefined &&
      (!record(project.site) || !Array.isArray(project.site.boundary) ||
        project.site.boundary.length < 3 || project.site.boundary.some(point => !xz(point))))
    errors.push('Invalid site boundary');
  const seen = new Set();
  for (const [key, collection] of [['zones', project?.zones], ['paths', project?.paths],
    ['signs', project?.signs], ['powerSources', project?.powerSources],
    ['objectGroups', project?.objectGroups]]) {
    for (const entry of Array.isArray(collection) ? collection : []) {
      if (!record(entry) || typeof entry.id !== 'string' || !entry.id || seen.has(entry.id))
        errors.push(`Invalid ${key} ID ${entry?.id ?? '?'}`);
      if (record(entry)) seen.add(entry.id);
      if (key === 'powerSources' && !(entry?.position === null || xyz(entry.position)))
        errors.push(`Invalid power source position ${entry?.id ?? '?'}`);
      if (key === 'zones') {
        const result = validateZone(entry);
        if (!result.ok) errors.push(`Invalid zone ${entry?.id ?? '?'}: ${result.reason}`);
      }
      if (key === 'signs' && (!(entry?.position === null || xyz(entry.position)) ||
          !Array.isArray(entry.hostRefs) || entry.hostRefs.some(ref =>
            typeof ref !== 'string' && !(record(ref) && typeof ref.id === 'string' && ref.id &&
              (ref.localPosition === undefined || xyz(ref.localPosition))))))
        errors.push(`Invalid sign ${entry?.id ?? '?'}`);
      if (key === 'paths' && entry?.coverage?.kind === 'legacy-grid-cells' &&
          (!Array.isArray(entry.coverage.cells) || entry.coverage.cells.some(cell =>
            !Array.isArray(cell) || cell.length !== 2 || !cell.every(Number.isSafeInteger))))
        errors.push(`Invalid path coverage ${entry?.id ?? '?'}`);
      if (key === 'objectGroups' && (!Array.isArray(entry?.memberIds) ||
          entry.memberIds.some(memberId => typeof memberId !== 'string') ||
          new Set(entry.memberIds).size !== entry.memberIds.length))
        errors.push(`Invalid group members ${entry?.id ?? '?'}`);
    }
  }
  const strips = [];
  for (const object of Array.isArray(project?.objects) ? project.objects : []) {
    if (!record(object) || typeof object.id !== 'string' || !object.id || seen.has(object.id) ||
        !TYPES.has(object.type) || typeof object.name !== 'string' ||
        !(object.position === null || xyz(object.position))) errors.push(`Invalid object ${object?.id ?? '?'}`);
    if (record(object)) seen.add(object.id);
    if (!Array.isArray(object?.strips) || (STRIP_REQUIRED_TYPES.has(object?.type) && object.strips.length < 1))
      errors.push(`Invalid strips on object ${object?.id ?? '?'}`);
    for (const strip of Array.isArray(object?.strips) ? object.strips : []) {
      if (seen.has(strip?.id)) errors.push(`Duplicate ID ${strip.id}`);
      seen.add(strip?.id);
      const check = validateStrip(strip);
      if (!check.valid) errors.push(...check.errors.map(message => `${strip?.id ?? '?'}: ${message}`));
      strips.push({ objectId: object?.id, stripId: strip?.id, ...check });
    }
  }
  const grouped = new Set();
  for (const group of Array.isArray(project?.objectGroups) ? project.objectGroups : [])
    for (const memberId of group.memberIds ?? []) {
      const member = project.objects.find(object => object.id === memberId);
      if (!member || !LIGHT_TYPES.has(member.type) || grouped.has(memberId))
        errors.push(`Invalid group member ${memberId}`);
      grouped.add(memberId);
    }
  const physical = { exceeded: strips.reduce((n, entry) => n + entry.summary.exceeded, 0),
    unknown: strips.reduce((n, entry) => n + entry.summary.unknown, 0), strips };
  return { valid: errors.length === 0, errors, physical };
}

const normalizedKey = key => key.replace(/[^a-z0-9]/gi, '').toLowerCase();
const PRIVATE_KEYS = new Set(['runtime', 'session', 'sessionid', 'td', 'tdconfig',
  'tdconnection', 'tdendpoint', 'tdurl', 'connectionconfig', 'connectionsettings',
  'websocket', 'websocketurl', 'wsurl', 'socketurl']);
const secretKey = key => key === 'authorization' || key === 'apikey' ||
  key.endsWith('token') || key.endsWith('password') || key.endsWith('secret');
const localPath = value => /^(?:file:|~\/|\/(?:Users|home|private|Volumes|var|tmp)\/|[a-z]:[\\/])/i.test(value);
function privateUrl(value) {
  if (!/^(?:https?|wss?|file):/i.test(value)) return false;
  try {
    const url = new URL(value);
    if (['ws:', 'wss:', 'file:'].includes(url.protocol) || url.username || url.password) return true;
    return [...url.searchParams.keys()].some(key =>
      /(?:token|signature|credential|secret|password|authorization|apikey|xamz)/i.test(normalizedKey(key)));
  } catch { return true; }
}
function portableValue(value) {
  if (Array.isArray(value)) return value.map(portableValue);
  if (!record(value)) return value;
  const result = {};
  for (const [key, entry] of Object.entries(value)) {
    const normalized = normalizedKey(key);
    if (PRIVATE_KEYS.has(normalized) || secretKey(normalized)) continue;
    if (typeof entry === 'string' && normalized !== 'name' &&
        (privateUrl(entry) || (/(?:path|uri|url|filename)$/.test(normalized) && localPath(entry))))
      continue;
    result[key] = portableValue(entry);
  }
  return result;
}

/** Export a document copy, preserving geometry while omitting session and credential data. */
export function serializeProject(project) {
  const result = validateProject(project);
  if (!result.valid) throw new Error(result.errors.join('; '));
  const portable = portableValue(JSON.parse(JSON.stringify(project)));
  const checked = validateProject(portable);
  if (!checked.valid) throw new Error(`Portable project invalid: ${checked.errors.join('; ')}`);
  return JSON.stringify(portable);
}

function legacyProject(source) {
  if (!Array.isArray(source.objects) || !Array.isArray(source.sources))
    throw new Error('Invalid legacy project');
  const project = createProject({ id: source.projectId ?? id('import'), name: source.name ?? 'Импортированный проект',
    seed: String(source.seed ?? 'legacy-unknown') });
  project.migrationReport = { sourceFormat: 'les-editor-next', sourceVersion: 1,
    unresolvedHeightAddresses: 0, derivedPlanarAddresses: 0, notices: [] };
  project.legacy = clone({ site: source.site ?? null, paths: source.paths ?? [], sources: source.sources,
    lightSigns: source.lightSigns ?? null, lightSignMapping: source.lightSignMapping ?? null,
    removedNatural: source.removedNatural ?? [],
    forestVisible: source.forestVisible, terrainSmoothness: source.terrainSmoothness });
  if (source.site != null) {
    if (!finite(source.site.width) || !finite(source.site.depth) || source.site.width <= 0 || source.site.depth <= 0)
      throw new Error('Invalid legacy site');
    const x = source.site.width / 2, z = source.site.depth / 2;
    project.site = { boundary: [{ x: -x, z: -z }, { x, z: -z }, { x, z }, { x: -x, z }],
      provenance: { sourceFormat: 'les-editor-next', original: clone(source.site) } };
  }
  project.powerSources = source.sources.map(power => {
    if (!record(power) || typeof power.id !== 'string' || !finite(power.x) || !finite(power.y))
      throw new Error('Invalid legacy power source');
    return { id: power.id, name: power.name ?? power.id, position: null,
      displayPosition: legacyXZ(power.x, power.y), assignedStripIds: [],
      provenance: { sourceFormat: 'les-editor-next', original: clone(power) } };
  });
  project.paths = (source.paths ?? []).map(path => {
    if (!record(path) || typeof path.id !== 'string' || !Array.isArray(path.cells) ||
        path.cells.some(cell => !Array.isArray(cell) || cell.length !== 2 || !cell.every(Number.isSafeInteger)))
      throw new Error('Invalid legacy path');
    return { id: path.id, name: path.name ?? path.id, position: null,
      coverage: { kind: 'legacy-grid-cells', cellSizeMetres: 1, originXZ: { x: 0, z: 0 },
        cells: clone(path.cells) },
      provenance: { sourceFormat: 'les-editor-next', original: clone(path) } };
  });
  const sourceById = new Map(project.powerSources.map(power => [power.id, power]));
  const needsDerivedPoints = source.objects.some(original =>
    original?.kind !== 'block' && !['tree', 'rock'].includes(original?.kind) && !Array.isArray(original?.points));
  const normalizedLegacy = needsDerivedPoints ? validateLegacyDocument(source) : null;
  for (const original of source.objects) {
    if (!record(original) || typeof original.id !== 'string' || !original.id ||
        !Number.isInteger(original.total) || original.total < 0 || original.total > 1500 ||
        original.total % 100 !== 0) throw new Error('Invalid legacy object');
    const type = ['tree', 'rock'].includes(original.kind) ? original.kind :
      original.kind === 'block' ? 'zone' : original.kind === 'line' || original.kind === 'wave' || original.kind === 'path' ? 'line' : 'shape';
    const object = { id: original.id, type, name: original.name ?? original.id, position: null,
      layoutMode: 'frozen', strips: [], provenance: { sourceFormat: 'les-editor-next',
        kind: original.kind, original: clone(original) } };
    if (finite(original.cx) && finite(original.cy))
      object.displayPosition = legacyXZ(original.cx, original.cy);
    if (type === 'zone') {
      if (![original.cx, original.cy, original.w, original.h].every(finite))
        throw new Error(`Invalid legacy zone ${original.id}`);
      const left = original.cx - original.w / 2, right = original.cx + original.w / 2;
      const top = original.cy - original.h / 2, bottom = original.cy + original.h / 2;
      project.zones.push({ id: original.id, name: object.name, position: null,
        polygon: [[left, top], [right, top], [right, bottom], [left, bottom]]
          .map(([x, y]) => { const p = legacyXZ(x, y); return [p.x, p.z]; }),
        verticalMode: 'all', blocksPlacementFor: true, provenance: object.provenance });
      continue;
    }
    if (LIGHT_TYPES.has(type)) {
      if (![20, 25, 30, 35].includes(original.step))
        throw new Error(`Legacy strip profile missing on ${original.id}`);
      let points = original.points;
      if (!Array.isArray(points)) {
        const normalized = normalizedLegacy.objects.find(item => item.id === original.id);
        const shape = legacyGeometry(normalized), planar = [...shape.points, ...shape.tail];
        const used = normalized.active + (shape.continued || 0);
        points = planar.map((point, i) => ({ strip: Math.floor(i / 100), index: i % 100,
          positionMetres: [(point[0] - LEGACY_ORIGIN.x) / LEGACY_UNIT,
            (point[1] - LEGACY_ORIGIN.y) / LEGACY_UNIT],
          status: legacyPointStatus(normalized, i, used) }));
        project.migrationReport.derivedPlanarAddresses += points.length;
      }
      for (let index = 0; index < original.total / 100; index++) {
        const strip = createLightObject('line', { id: `${original.id}:legacy:${index}`, connectionLengthMetres: original.step / 100 }).strips[0];
        strip.id = `${original.id}:strip:${index}`;
        strip.lengthSource = 'legacy-profile';
        object.strips.push(strip);
        const sourceId = Object.hasOwn(original.stripSources ?? {}, index)
          ? original.stripSources[index] : original.sourceId;
        if (sourceId != null) {
          const power = sourceById.get(sourceId);
          if (!power) throw new Error(`Missing legacy power source ${sourceId}`);
          power.assignedStripIds.push(strip.id);
        }
      }
      const seen = new Set();
      for (const point of points) {
        const address = point?.physicalAddress ?? (Number.isInteger(point?.index) ? point.index + 1 : null);
        if (!record(point) || !Number.isInteger(point.strip) || !Number.isInteger(address) ||
            (point.index !== undefined && point.index !== address - 1) ||
            point.strip < 0 || point.strip >= object.strips.length || address < 1 ||
            address > 100 || !Array.isArray(point.positionMetres) ||
            point.positionMetres.length !== 2 || !point.positionMetres.every(finite) ||
            !STATUSES.has(point.status)) throw new Error(`Invalid legacy point on ${original.id}`);
        const key = `${point.strip}:${address}`;
        if (seen.has(key)) throw new Error(`Duplicate legacy address ${key}`);
        seen.add(key);
        const pixel = object.strips[point.strip].pixels[address - 1];
        pixel.status = point.status;
        pixel.positionSource = 'legacy-illustrative';
        pixel.displayPosition = { x: point.positionMetres[0], z: point.positionMetres[1] };
        project.migrationReport.unresolvedHeightAddresses++;
      }
      // Absent legacy point records are kept as unplaced physical slots.
      project.migrationReport.notices.push(`${original.id}: planar points need a height rule before physical placement`);
    }
    project.objects.push(object);
  }
  if (source.lightSigns != null) {
    if (!Array.isArray(source.lightSigns.groups)) throw new Error('Invalid legacy signs');
    const mapped = new Map((source.lightSignMapping ?? []).map(item => [item.id, item]));
    for (const group of source.lightSigns.groups) {
      if (!record(group) || !Array.isArray(group.parts)) throw new Error('Invalid legacy sign group');
      for (const part of group.parts) {
        if (!record(part) || typeof part.id !== 'string') throw new Error('Invalid legacy sign');
        const cue = mapped.get(part.id);
        const displayPosition = Array.isArray(cue?.positionMetres) && cue.positionMetres.length === 2 &&
          cue.positionMetres.every(finite)
          ? { x: cue.positionMetres[0], z: cue.positionMetres[1] } : null;
        project.signs.push({ id: part.id, groupId: group.id ?? null, name: part.name ?? part.shape,
          shape: part.shape, color: part.color ?? source.lightSigns.colors?.[part.tone] ?? null,
          position: null, displayPosition, hostRefs: [group.treeId, group.endTreeId].filter(Boolean),
          attachment: { placement: group.placement ?? 'trunk', heightAboveHostMetres: group.heightMetres ?? null },
          displaySizeMetres: group.displaySizeMetres ?? null,
          productSizeMetres: group.productSizeMetres ?? null,
          physicalPixelMap: null,
          provenance: { sourceFormat: 'les-editor-next', group: clone(group), part: clone(part),
            mapping: cue ? clone(cue) : null } });
      }
    }
  }
  return project;
}

export function importProject(input) {
  const source = typeof input === 'string' ? JSON.parse(input) : clone(input);
  let project = source?.format === 'les-editor-next' && source.version === 1
    ? legacyProject(source) : source;
  if (project?.format === 'les-project' && project.schemaVersion === 2) {
    // Additive fields in early v2 drafts were optional. Never synthesize strip pixels or positions.
    for (const key of ['zones', 'paths', 'signs', 'powerSources', 'objectGroups'])
      if (project[key] === undefined) project[key] = [];
    if (project.site === undefined) project.site = null;
    if (record(project.world) && project.world.seed === undefined && typeof project.seed === 'string')
      project.world.seed = project.seed;
    if (record(project.world) && project.world.overrides === undefined)
      project.world.overrides = {};
  }
  const check = validateProject(project);
  if (!check.valid) throw new Error(check.errors.join('; '));
  return project;
}

function layoutSignature(project) {
  return JSON.stringify(project.objects.flatMap(object => object.strips.map(strip =>
    [strip.id, object.id, strip.pixels.map(pixel =>
      [pixel.address, pixel.status, pixel.position])]))
    .sort((a, b) => a[0].localeCompare(b[0])));
}

function showSignature(project) {
  return JSON.stringify({ show: project.show ?? null,
    roleBindings: project.roleBindings ?? null,
    audio: project.audio ?? null });
}

export function createHistory(initialProject) {
  let current = importProject(initialProject);
  let past = [], future = [];
  const publish = (next, prior) => {
    const changedLayout = layoutSignature(next) !== layoutSignature(prior);
    const changedShow = showSignature(next) !== showSignature(prior);
    next.documentRevision = current.documentRevision + 1;
    next.layoutRevision = current.layoutRevision + Number(changedLayout);
    next.showRevision = current.showRevision + Number(changedShow);
    current = next;
    return clone(current);
  };
  return {
    get current() { return clone(current); },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    commit(mutator, { baseRevision = current.documentRevision } = {}) {
      if (typeof mutator !== 'function') throw new Error('A transaction function is required');
      if (baseRevision !== current.documentRevision) throw new Error('Stale document revision');
      const next = clone(current);
      mutator(next);
      const check = validateProject(next);
      if (!check.valid) throw new Error(check.errors.join('; '));
      if (layoutSignature(next) !== layoutSignature(current) && check.physical.exceeded)
        throw new Error(`Physical connection length exceeded on ${check.physical.exceeded} link(s)`);
      if (JSON.stringify(next) === JSON.stringify(current)) return clone(current);
      past.push(clone(current)); future = [];
      return publish(next, current);
    },
    undo() {
      if (!past.length) return clone(current);
      const prior = current, next = past.pop();
      future.push(clone(prior));
      return publish(next, prior);
    },
    redo() {
      if (!future.length) return clone(current);
      const prior = current, next = future.pop();
      past.push(clone(prior));
      return publish(next, prior);
    },
  };
}
