import { importProject, serializeProject, validateStrip } from './domain.js';

const clone = value => structuredClone(value);
const finite = Number.isFinite;
const asXZ = value => Array.isArray(value)
  ? value.length >= 2 && finite(value[0]) && finite(value[1]) ? { x: value[0], z: value[1] } : null
  : value && finite(value.x) && finite(value.z) ? { x: value.x, z: value.z } : null;
const xz = value => !!asXZ(value);
const xml = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
const csv = value => {
  const string = value == null ? '' : String(value);
  return /[",\r\n]/.test(string) ? `"${string.replaceAll('"', '""')}"` : string;
};
const compact = n => Number(n.toFixed(2));
const placement = pixel => pixel.position ? 'authored'
  : pixel.positionSource === 'legacy-illustrative' || xz(pixel.displayPosition)
    ? 'legacy-illustrative' : 'unplaced';
const padPlanBounds = bounds => {
  if (!bounds || ![bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ].every(finite) ||
      bounds.maxX < bounds.minX || bounds.maxZ < bounds.minZ)
    throw new Error('Invalid SVG viewport bounds');
  const { minX, maxX, minZ, maxZ } = bounds;
  return { ...bounds,
    minX: minX === maxX ? minX - .5 : minX,
    maxX: minX === maxX ? maxX + .5 : maxX,
    minZ: minZ === maxZ ? minZ - .5 : minZ,
    maxZ: minZ === maxZ ? maxZ + .5 : maxZ };
};

/** Preserve every legacy 1 m cell as its own exact planar coverage rectangle. */
export function legacyPathRectangles(path) {
  const coverage = path?.coverage;
  if (coverage?.kind !== 'legacy-grid-cells') return [];
  const size = coverage.cellSizeMetres ?? 1, origin = asXZ(coverage.originXZ ?? { x: 0, z: 0 });
  if (!finite(size) || size <= 0 || !origin || !Array.isArray(coverage.cells) ||
      coverage.cells.some(cell => !Array.isArray(cell) || cell.length !== 2 ||
        !cell.every(Number.isSafeInteger))) throw new Error('Invalid legacy path coverage');
  return coverage.cells.map(([column, row]) => ({
    minX: origin.x + column * size, minZ: origin.z + row * size,
    maxX: origin.x + (column + 1) * size, maxZ: origin.z + (row + 1) * size,
  }));
}

function boundsOf(project, strips) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  let physical = 0, illustrative = 0;
  const add = (point, kind) => {
    const plan = asXZ(point);
    if (!plan) return;
    minX = Math.min(minX, plan.x); maxX = Math.max(maxX, plan.x);
    minZ = Math.min(minZ, plan.z); maxZ = Math.max(maxZ, plan.z);
    if (kind === 'physical') physical++; else illustrative++;
  };
  for (const strip of strips) for (const pixel of strip.pixels)
    add(pixel.position ?? pixel.displayPosition, pixel.position ? 'physical' : 'illustrative');
  for (const object of project.objects) {
    add(object.position ?? object.displayPosition, object.position ? 'physical' : 'illustrative');
    const legacy = object.provenance?.original;
    if (legacy && [legacy.cx, legacy.cy, legacy.w, legacy.h].every(finite)) {
      const cx = (legacy.cx - 525) / 75, cz = (legacy.cy - 282.5) / 75;
      const rx = legacy.w / 150, rz = legacy.h / 150;
      add({ x: cx - rx, z: cz - rz }, 'illustrative');
      add({ x: cx + rx, z: cz + rz }, 'illustrative');
    }
    if (Array.isArray(object.footprint)) for (const point of object.footprint) add(point, 'physical');
  }
  for (const sign of project.signs) add(sign.position ?? sign.displayPosition,
    sign.position ? 'physical' : 'illustrative');
  for (const power of project.powerSources) add(power.position ?? power.displayPosition,
    power.position ? 'physical' : 'illustrative');
  for (const zone of project.zones) for (const point of zone.polygon ?? []) add(point,
    zone.provenance?.sourceFormat ? 'illustrative' : 'physical');
  for (const path of project.paths) {
    const coverage = path.coverage;
    if (coverage?.kind === 'legacy-grid-cells') {
      for (const rectangle of legacyPathRectangles(path)) {
        add({ x: rectangle.minX, z: rectangle.minZ }, 'illustrative');
        add({ x: rectangle.maxX, z: rectangle.maxZ }, 'illustrative');
      }
    } else {
      const halfWidth = Math.max(0, path.width ?? 0) / 2;
      for (const point of path.points ?? path.centerline ?? []) {
        const p = asXZ(point);
        if (!p) continue;
        add({ x: p.x - halfWidth, z: p.z - halfWidth }, 'physical');
        add({ x: p.x + halfWidth, z: p.z + halfWidth }, 'physical');
      }
    }
  }
  for (const point of project.site?.boundary ?? []) add(point, 'physical');
  if (minX === Infinity) return { minX: -1, maxX: 1, minZ: -1, maxZ: 1,
    source: 'empty-fallback', physicalPoints: 0, illustrativePoints: 0 };
  return padPlanBounds({ minX, maxX, minZ, maxZ,
    source: physical && illustrative ? 'mixed' : physical ? 'physical' : 'illustrative',
    physicalPoints: physical, illustrativePoints: illustrative });
}

/** Capture one revision before generating JSON, CSV or SVG. No exporter reads the live document. */
export function createExportSnapshot(input, { exportedAt = new Date().toISOString() } = {}) {
  const project = JSON.parse(serializeProject(importProject(input)));
  const warnings = [];
  const counts = { strips: 0, pixels: 0, used: 0, off: 0, reserve: 0,
    connections: 0, exceeded: 0, unknown: 0, signs: project.signs.length,
    powerSources: project.powerSources.length, paths: project.paths.length, zones: project.zones.length };
  const strips = project.objects.flatMap(object => object.strips.map(strip => {
    const check = validateStrip(strip);
    const pixels = strip.pixels.map(pixel => ({ id: `${strip.id}:${pixel.address}`, address: pixel.address,
      status: pixel.status, placementState: placement(pixel), position: clone(pixel.position),
      displayPosition: pixel.displayPosition ? clone(pixel.displayPosition) : null }));
    counts.strips++; counts.pixels += pixels.length; counts.connections += check.connections.length;
    for (const pixel of pixels) counts[pixel.status]++;
    counts.exceeded += check.summary.exceeded; counts.unknown += check.summary.unknown;
    if (check.summary.exceeded) warnings.push({ code: 'connection-exceeded', id: strip.id,
      count: check.summary.exceeded, message: `${strip.id}: превышена длина ${check.summary.exceeded} соединений` });
    if (check.summary.unknown) warnings.push({ code: 'connection-unknown', id: strip.id,
      count: check.summary.unknown, message: `${strip.id}: нет координат для ${check.summary.unknown} соединений` });
    if (check.summary.distancePossible || check.summary.routeLengthPossible)
      warnings.push({ code: 'routing-unverified', id: strip.id,
        count: check.summary.distancePossible + check.summary.routeLengthPossible,
        message: `${strip.id}: обход препятствий и укладка провода не проверены` });
    return { id: strip.id, objectId: object.id, objectName: object.name,
      connectionLengthMetres: strip.connectionLengthMetres, lengthSource: strip.lengthSource ?? 'unknown',
      pixels, connections: clone(check.connections), summary: clone(check.summary) };
  }));
  for (const sign of project.signs) if (!sign.physicalPixelMap)
    warnings.push({ code: 'sign-unmapped', id: sign.id, count: 1,
      message: `${sign.id}: физическая адресация знака не задана` });
  for (const entry of [...project.signs, ...project.powerSources, ...project.objects])
    if (entry.position === null && !entry.displayPosition)
      warnings.push({ code: 'entity-position-unknown', id: entry.id, count: 1,
        message: `${entry.id}: положение неизвестно` });
  const bounds = boundsOf(project, strips);
  if (bounds.illustrativePoints) warnings.push({ code: 'illustrative-position', id: null,
    count: bounds.illustrativePoints, message: 'Часть координат служебная или плоская; физическая высота неизвестна' });
  const objects = project.objects.map(object => ({ id: object.id, type: object.type, name: object.name,
    position: clone(object.position), displayPosition: clone(object.displayPosition ?? null),
    stripIds: object.strips.map(strip => strip.id),
    footprint: clone(object.footprint ?? null),
    legacyFootprint: object.provenance?.original &&
      [object.provenance.original.cx, object.provenance.original.cy,
        object.provenance.original.w, object.provenance.original.h].every(finite)
      ? { cx: (object.provenance.original.cx - 525) / 75,
        cz: (object.provenance.original.cy - 282.5) / 75,
        width: object.provenance.original.w / 75, depth: object.provenance.original.h / 75 }
      : null }));
  return { snapshotKind: 'les-export-snapshot', format: 'les-assembly', schemaVersion: 2,
    projectId: project.id, projectName: project.name, revision: project.documentRevision,
    layoutRevision: project.layoutRevision, exportedAt,
    coordinateSystem: clone(project.coordinateSystem), bounds, counts, warnings,
    world: clone(project.world), site: clone(project.site ?? null),
    objectGroups: clone(project.objectGroups),
    objects, strips, signs: clone(project.signs), powerSources: clone(project.powerSources),
    paths: clone(project.paths), zones: clone(project.zones) };
}

const snapshotOf = value => {
  if (value?.snapshotKind !== 'les-export-snapshot') return createExportSnapshot(value);
  const bounds = padPlanBounds(value.bounds);
  return bounds.minX === value.bounds.minX && bounds.maxX === value.bounds.maxX &&
    bounds.minZ === value.bounds.minZ && bounds.maxZ === value.bounds.maxZ
    ? value : { ...value, bounds };
};

export function exportAssemblyJSON(projectOrSnapshot) {
  const snapshot = snapshotOf(projectOrSnapshot);
  const { snapshotKind, ...publicData } = snapshot;
  return JSON.stringify(publicData, null, 2);
}

export function exportAssemblyCSV(projectOrSnapshot) {
  const snapshot = snapshotOf(projectOrSnapshot);
  const header = ['kind', 'id', 'objectId', 'stripId', 'address', 'from', 'to', 'status',
    'placementState', 'x', 'y', 'z', 'displayX', 'displayZ', 'connectionLengthMetres',
    'routeLengthMetres', 'estimatedUnusedMetres', 'detail'];
  const rows = [header];
  const put = fields => rows.push(header.map(key => fields[key] ?? ''));
  for (const strip of snapshot.strips) {
    for (const pixel of strip.pixels) put({ kind: 'pixel', id: pixel.id,
      objectId: strip.objectId, stripId: strip.id, address: pixel.address, status: pixel.status,
      placementState: pixel.placementState, x: pixel.position?.x, y: pixel.position?.y,
      z: pixel.position?.z, displayX: pixel.displayPosition?.x,
      displayZ: pixel.displayPosition?.z, connectionLengthMetres: strip.connectionLengthMetres });
    for (const link of strip.connections) put({ kind: 'connection',
      id: `${strip.id}:${link.from}-${link.to}`, objectId: strip.objectId,
      stripId: strip.id, from: link.from, to: link.to, status: link.status,
      connectionLengthMetres: strip.connectionLengthMetres,
      routeLengthMetres: link.routeLengthMetres,
      estimatedUnusedMetres: link.estimatedUnusedMetres,
      detail: JSON.stringify({ chordMetres: link.chordMetres }) });
  }
  for (const object of snapshot.objects) put({ kind: 'object', id: object.id,
    objectId: object.id, status: object.type, x: object.position?.x, y: object.position?.y,
    z: object.position?.z, displayX: object.displayPosition?.x,
    displayZ: object.displayPosition?.z, detail: JSON.stringify({ name: object.name,
      stripIds: object.stripIds, footprint: object.footprint, legacyFootprint: object.legacyFootprint }) });
  for (const [kind, entries] of [['group', snapshot.objectGroups], ['sign', snapshot.signs], ['power', snapshot.powerSources],
    ['path', snapshot.paths], ['zone', snapshot.zones]]) for (const entry of entries)
    put({ kind, id: entry.id, status: entry.position ? 'placed' : 'unknown',
      x: entry.position?.x, y: entry.position?.y, z: entry.position?.z,
      displayX: entry.displayPosition?.x, displayZ: entry.displayPosition?.z,
      detail: JSON.stringify(entry) });
  for (const warning of snapshot.warnings) put({ kind: 'warning', id: warning.id,
    status: warning.code, detail: warning.message });
  return rows.map(row => row.map(csv).join(',')).join('\n') + '\n';
}

export function exportSVG(projectOrSnapshot, { width = 1200, sceneHeight = 820,
  viewportBounds = null, scalePixelsPerMetre = null, pageInfo = null } = {}) {
  const snapshot = snapshotOf(projectOrSnapshot);
  if (!Number.isInteger(width) || width < 400 || width > 8192 ||
      !Number.isInteger(sceneHeight) || sceneHeight < 400 || sceneHeight > 8192)
    throw new Error('Invalid SVG dimensions');
  const margin = 70, top = 90, bottom = sceneHeight - 70;
  const { minX, maxX, minZ, maxZ } = padPlanBounds(viewportBounds ?? snapshot.bounds);
  const dx = Math.max(maxX - minX, .1), dz = Math.max(maxZ - minZ, .1);
  const fitScale = Math.min((width - 2 * margin) / dx, (bottom - top) / dz);
  if (scalePixelsPerMetre !== null && (!finite(scalePixelsPerMetre) ||
      scalePixelsPerMetre <= 0 || scalePixelsPerMetre > fitScale + 1e-8))
    throw new Error('Invalid SVG fixed scale');
  const scale = scalePixelsPerMetre ?? fitScale;
  const left = margin + ((width - 2 * margin) - dx * scale) / 2;
  const plotTop = top + ((bottom - top) - dz * scale) / 2;
  const right = left + dx * scale, plotBottom = plotTop + dz * scale;
  const at = point => {
    const p = asXZ(point);
    if (!p) throw new Error('Invalid plan point');
    return [left + (p.x - minX) * scale, plotTop + (maxZ - p.z) * scale];
  };
  const circle = (point, radius, attributes = '') => {
    const [x, y] = at(point);
    return `<circle cx="${x.toFixed(3)}" cy="${y.toFixed(3)}" r="${radius}" ${attributes}/>`;
  };
  const path = points => points.map((point, i) => `${i ? 'L' : 'M'}${at(point).map(n => n.toFixed(3)).join(' ')}`).join(' ');
  const parts = [];
  const gridStep = Math.max(1, 2 ** Math.ceil(Math.log2(Math.max(dx, dz) / 24)));
  const firstX = Math.ceil(minX / gridStep) * gridStep;
  const firstZ = Math.ceil(minZ / gridStep) * gridStep;
  for (let x = firstX; x <= maxX; x += gridStep) {
    const [px] = at({ x, z: minZ });
    parts.push(`<path d="M${px.toFixed(2)} ${plotTop}V${plotBottom}" stroke="#e2e4de" stroke-width="1"/>`);
  }
  for (let z = firstZ; z <= maxZ; z += gridStep) {
    const [, py] = at({ x: minX, z });
    parts.push(`<path d="M${left} ${py.toFixed(2)}H${right}" stroke="#e2e4de" stroke-width="1"/>`);
  }
  if (Array.isArray(snapshot.site?.boundary))
    parts.push(`<path data-site="${xml(snapshot.projectId)}" d="${path(snapshot.site.boundary)} Z" fill="none" stroke="#6d8778" stroke-width="1.5" stroke-dasharray="5 4"/>`);
  for (const zone of snapshot.zones) if (Array.isArray(zone.polygon) && zone.polygon.every(xz))
    parts.push(`<path data-zone="${xml(zone.id)}" d="${path(zone.polygon)} Z" fill="#c0805b33" stroke="#a3623b" stroke-width="2"/>`);
  for (const trail of snapshot.paths) {
    const coverage = trail.coverage;
    if (coverage?.kind === 'legacy-grid-cells') {
      const cells = legacyPathRectangles(trail).map(rectangle => {
        const a = { x: rectangle.minX, z: rectangle.minZ };
        const b = { x: rectangle.maxX, z: rectangle.maxZ };
        return `${path([a, { x: b.x, z: a.z }, b, { x: a.x, z: b.z }])} Z`;
      }).join(' ');
      parts.push(`<path data-path="${xml(trail.id)}" d="${cells}" fill="#b3a18655" stroke="#9b865e" stroke-width=".8"/>`);
    } else if (Array.isArray(trail.points ?? trail.centerline))
      parts.push(`<path data-path="${xml(trail.id)}" d="${path(trail.points ?? trail.centerline)}" fill="none" stroke="#9b865e" stroke-width="4"/>`);
  }
  for (const object of snapshot.objects) {
    if (object.legacyFootprint && ['tree', 'rock'].includes(object.type)) {
      const r = Math.max(object.legacyFootprint.width, object.legacyFootprint.depth) * scale / 2;
      parts.push(circle({ x: object.legacyFootprint.cx, z: object.legacyFootprint.cz },
        Math.max(2, r), `data-object="${xml(object.id)}" fill="${object.type === 'tree' ? '#63897933' : '#8b918933'}" stroke="#7b8c7e" stroke-dasharray="4 3"`));
    } else if (object.position || object.displayPosition) {
      const point = object.position ?? object.displayPosition;
      parts.push(circle(point, 4, `data-object="${xml(object.id)}" fill="#3e7163"`));
    }
  }
  for (const strip of snapshot.strips) {
    for (const link of strip.connections) {
      const a = strip.pixels[link.from - 1].position, b = strip.pixels[link.to - 1].position;
      if (a && b) parts.push(`<path data-link="${xml(strip.id)}:${link.from}-${link.to}" d="${path([a, b])}" fill="none" stroke="${link.status === 'exceeded' ? '#d15b4d' : '#617f7d'}" stroke-width="1.1"/>`);
    }
    for (const pixel of strip.pixels) {
      const point = pixel.position ?? pixel.displayPosition;
      if (!point) continue;
      const color = pixel.status === 'used' ? '#66c5a5' : pixel.status === 'off' ? '#858c89' : '#f4f2e8';
      const legacy = pixel.placementState === 'legacy-illustrative';
      parts.push(circle(point, 3.6, `data-strip="${xml(strip.id)}" data-address="${pixel.address}" data-status="${pixel.status}" data-placement="${pixel.placementState}" fill="${legacy ? '#ffffff' : color}" stroke="${legacy ? '#b46b4f' : '#285448'}" stroke-width="1.2"${legacy || pixel.status === 'reserve' ? ' stroke-dasharray="2 2"' : ''}`));
    }
  }
  for (const [kind, entries, color] of [['sign', snapshot.signs, '#d1a85c'],
    ['power', snapshot.powerSources, '#5278a4']]) for (const entry of entries) {
    const point = entry.position ?? entry.displayPosition;
    if (point) parts.push(circle(point, 6, `data-${kind}="${xml(entry.id)}" fill="${color}" stroke="#ffffff" stroke-width="1.2"`));
  }
  const legendRows = [
    `${snapshot.counts.strips} лент · ${snapshot.counts.pixels} адресов · ${snapshot.counts.connections} внутренних соединений`,
    `${snapshot.counts.used} используется · ${snapshot.counts.off} выключено · ${snapshot.counts.reserve} в резерве`,
    `Неизвестные координаты: ${snapshot.counts.unknown} звеньев · Превышена длина: ${snapshot.counts.exceeded}`,
    ...snapshot.objects.map(entry => `${entry.type} ${entry.id} · ${entry.name}`),
    ...snapshot.objectGroups.map(entry => `Группа ${entry.id} · ${entry.name} · ${entry.memberIds.join(', ')}`),
    ...snapshot.signs.map(entry => `Знак ${entry.id} · ${entry.name} · ${entry.physicalPixelMap ? 'адреса заданы' : 'физическая адресация не задана'}`),
    ...snapshot.powerSources.map(entry => `Питание ${entry.id} · ${entry.name}`),
    ...snapshot.paths.map(entry => `Тропа ${entry.id} · ${entry.name}`),
    ...snapshot.zones.map(entry => `Зона ${entry.id} · ${entry.name}`),
    ...snapshot.warnings.map(warning => `⚠ ${warning.message}`),
  ];
  const height = sceneHeight + 70 + legendRows.length * 19;
  const legend = legendRows.map((row, index) => `<text x="${margin}" y="${sceneHeight + 32 + index * 19}" font-size="13" fill="${row.startsWith('⚠') ? '#a65343' : '#304641'}">${xml(row)}</text>`).join('');
  const metadata = xml(JSON.stringify({ projectId: snapshot.projectId, revision: snapshot.revision,
    bounds: snapshot.bounds, viewportBounds: { minX, maxX, minZ, maxZ },
    scalePixelsPerMetre: scale, page: pageInfo, strips: snapshot.strips, signs: snapshot.signs,
    powerSources: snapshot.powerSources, paths: snapshot.paths, zones: snapshot.zones,
    objectGroups: snapshot.objectGroups, warnings: snapshot.warnings }));
  const pageLabel = pageInfo ? ` · ${xml(pageInfo.id)} · соседи: ${xml(Object.entries(pageInfo.neighbors)
    .filter(([, id]) => id).map(([side, id]) => `${side} ${id}`).join(', ') || 'нет')}` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" data-scale-px-per-metre="${scale}" role="img" aria-label="Монтажная схема ${xml(snapshot.projectName)}"><metadata>${metadata}</metadata><rect width="100%" height="100%" fill="#f6f5ef"/><text x="${margin}" y="42" font-size="22" fill="#243f37">${xml(snapshot.projectName)}</text><text x="${margin}" y="65" font-size="12" fill="#60756d">${xml(snapshot.projectId)} · редакция ${snapshot.revision} · ${xml(snapshot.exportedAt)} · метры X/Z, Y вверх${pageLabel}</text><defs><clipPath id="les-plan-clip"><rect x="${left}" y="${plotTop}" width="${dx * scale}" height="${dz * scale}"/></clipPath></defs><rect x="${left}" y="${plotTop}" width="${dx * scale}" height="${dz * scale}" fill="#ffffff" stroke="#c7d2c9"/><g clip-path="url(#les-plan-clip)">${parts.join('')}</g><text x="${margin}" y="${sceneHeight - 22}" font-size="12" fill="#60756d">Сетка ${gridStep} м · ${compact(dx)} × ${compact(dz)} м · масштаб ${compact(scale)} px/м · пунктир = условная позиция</text>${legend}</svg>`;
}

/** Package-facing manifest: only semantic resource identifiers, never local paths or credentials. */
export function createAssemblyManifest(projectOrSnapshot, { resourceRefs = [] } = {}) {
  const snapshot = snapshotOf(projectOrSnapshot);
  const safeRef = value => typeof value === 'string' && value.length > 0 &&
    !/^(?:file:|~\/|\/|[a-z]:[\\/])/i.test(value) && !/[?\\]/.test(value) &&
    !/:\/\//.test(value) && !value.split('/').includes('..');
  if (!Array.isArray(resourceRefs) || resourceRefs.some(ref => !ref ||
      !safeRef(ref.id) || !safeRef(ref.kind) ||
      !['included', 'missing', 'external'].includes(ref.status) ||
      Object.keys(ref).some(key => !['id', 'kind', 'status', 'version', 'sha256'].includes(key)) ||
      ref.version !== undefined && !safeRef(ref.version) ||
      ref.sha256 !== undefined && !/^[0-9a-f]{64}$/i.test(ref.sha256)))
    throw new Error('Invalid resource ref');
  return { format: 'les-assembly-manifest', version: 1,
    projectId: snapshot.projectId, revision: snapshot.revision,
    layoutRevision: snapshot.layoutRevision, exportedAt: snapshot.exportedAt,
    bounds: clone(snapshot.bounds), counts: clone(snapshot.counts),
    missingData: clone(snapshot.warnings.filter(warning =>
      ['connection-unknown', 'routing-unverified', 'sign-unmapped',
        'entity-position-unknown', 'illustrative-position'].includes(warning.code))),
    warnings: clone(snapshot.warnings), resourceRefs: clone(resourceRefs) };
}

/** Split the full project plan into fixed-size metre tiles with deliberate overlaps. */
export function createAssemblyFragments(projectOrSnapshot, {
  tileWidthMetres = 10, tileDepthMetres = 10, overlapMetres = .5, resourceRefs = [],
} = {}) {
  if (![tileWidthMetres, tileDepthMetres, overlapMetres].every(finite) ||
      tileWidthMetres <= 0 || tileDepthMetres <= 0 || overlapMetres < 0 ||
      overlapMetres >= tileWidthMetres || overlapMetres >= tileDepthMetres)
    throw new Error('Invalid fragment overlap or tile dimensions');
  const snapshot = snapshotOf(projectOrSnapshot);
  const { minX, maxX, minZ, maxZ } = snapshot.bounds;
  const stepX = tileWidthMetres - overlapMetres;
  const stepZ = tileDepthMetres - overlapMetres;
  const columns = Math.max(1, Math.ceil(Math.max(0, maxX - minX - tileWidthMetres) / stepX) + 1);
  const rows = Math.max(1, Math.ceil(Math.max(0, maxZ - minZ - tileDepthMetres) / stepZ) + 1);
  if (columns * rows > 500) throw new Error('Too many assembly fragment pages');
  const width = 1200, sceneHeight = 820;
  const scalePixelsPerMetre = Math.min((width - 140) / tileWidthMetres,
    (sceneHeight - 160) / tileDepthMetres);
  const pageId = (row, column) => `r${String(row + 1).padStart(2, '0')}-c${String(column + 1).padStart(2, '0')}`;
  const pages = [];
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const id = pageId(row, column);
    const pageBounds = { minX: minX + column * stepX,
      maxX: minX + column * stepX + tileWidthMetres,
      maxZ: maxZ - row * stepZ,
      minZ: maxZ - row * stepZ - tileDepthMetres };
    const neighbors = { north: row ? pageId(row - 1, column) : null,
      south: row < rows - 1 ? pageId(row + 1, column) : null,
      west: column ? pageId(row, column - 1) : null,
      east: column < columns - 1 ? pageId(row, column + 1) : null };
    const info = { id, row: row + 1, column: column + 1, neighbors };
    pages.push({ ...info, bounds: pageBounds, scalePixelsPerMetre,
      svg: exportSVG(snapshot, { width, sceneHeight, viewportBounds: pageBounds,
        scalePixelsPerMetre, pageInfo: info }) });
  }
  const manifest = { ...createAssemblyManifest(snapshot, { resourceRefs }),
    format: 'les-assembly-fragments', tileWidthMetres, tileDepthMetres,
    overlapMetres, scalePixelsPerMetre, rows, columns,
    pages: pages.map(({ svg, ...page }) => page) };
  return { snapshot, manifest, pages };
}
