// Tiny in-process result cache. On a serverless platform each warm instance keeps its own copy for a short time,
// so repeated page loads (same user scope + filters) are instant; imports clear it.
const store = new Map();
const MAX = 300;
export function clearCache() { store.clear(); }
export async function cached(key, ttlMs, fn) {
  const hit = store.get(key);
  if (hit && hit.exp > Date.now()) return hit.value;
  const value = await fn();
  if (store.size >= MAX) store.delete(store.keys().next().value);
  store.set(key, { exp: Date.now() + ttlMs, value });
  return value;
}
