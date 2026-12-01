/** Shared deterministic identity for rendered tree geometry and spatial proxies. */
export const TREE_VARIANT_SIZES = Object.freeze({ 0: 'medium', 1: 'small', 2: 'large' });

const TREE_FAMILIES = new Set(['T01', 'T02', 'T03']);
const SMALL_PROXIES = Object.freeze({
  T01: Object.freeze({ radius: 0.36, height: 6.3 }),
  T02: Object.freeze({ radius: 0.28, height: 6.3 }),
  T03: Object.freeze({ radius: 0.22, height: 6.3 }),
});

export function treeVariantForDescriptor(descriptor) {
  if (!TREE_FAMILIES.has(descriptor?.familyId)) return 0;
  if (Number.isInteger(descriptor.variant) && Object.hasOwn(TREE_VARIANT_SIZES, descriptor.variant)) return descriptor.variant;
  const code = String(descriptor.id ?? `${descriptor.x}:${descriptor.z}`);
  let hash = 0;
  for (const character of code) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return (hash >>> 0) % 3;
}

export function treeProxyForVariant(familyId, variant, baseProxy) {
  if (!baseProxy || !TREE_FAMILIES.has(familyId)) return baseProxy;
  if (!Object.hasOwn(TREE_VARIANT_SIZES, variant)) throw new RangeError('tree variant must be 0, 1 or 2');
  if (familyId === 'T01' && variant === 2) return { ...baseProxy, radius: .71 };
  return variant === 1 ? { ...baseProxy, ...SMALL_PROXIES[familyId] } : { ...baseProxy };
}
