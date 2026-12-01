// Stable geometry-only grouping for a small bounded pool of local lights.
export function buildLightGroups(points, { cellSize = 6, maxGroups = 8 } = {}) {
  if (!(cellSize > 0) || !Number.isInteger(maxGroups) || maxGroups < 1) throw new Error('Invalid light grouping profile');
  const cells = new Map();
  points.forEach((p, index) => {
    const key = `${Math.floor(p.x / cellSize)},${Math.floor(p.z / cellSize)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(index);
  });
  const center = indices => {
    const n = indices.length;
    return { x: indices.reduce((s, i) => s + points[i].x, 0) / n,
      y: indices.reduce((s, i) => s + points[i].y, 0) / n,
      z: indices.reduce((s, i) => s + points[i].z, 0) / n };
  };
  const groups = [...cells.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([key, indices]) => ({ key, indices, center: center(indices) }));
  while (groups.length > maxGroups) {
    let ai = 0, bi = 1, best = Infinity;
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i].center, b = groups[j].center;
      const d = (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
      if (d < best) { best = d; ai = i; bi = j; }
    }
    groups[ai].indices.push(...groups[bi].indices);
    groups[ai].center = center(groups[ai].indices);
    groups[ai].key += `+${groups[bi].key}`;
    groups.splice(bi, 1);
  }
  return groups.map(g => ({ indices: g.indices, center: g.center,
    radius: Math.max(2, ...g.indices.map(i => Math.hypot(points[i].x - g.center.x, points[i].z - g.center.z))) }));
}

export function chooseLod(distance, previous, threshold = 38, hysteresis = 4) {
  if (!Number.isFinite(distance) || distance < 0) throw new Error('Invalid camera distance');
  const near = previous === 0 ? 14 : previous === undefined ? 12 : 10;
  if (distance < near) return 0;
  if (previous === 0) return distance > threshold + hysteresis ? 2 : 1;
  if (previous === 1) return distance > threshold + hysteresis ? 2 : 1;
  if (previous === 2) return distance < threshold - hysteresis ? 1 : 2;
  return distance > threshold ? 2 : 1;
}
