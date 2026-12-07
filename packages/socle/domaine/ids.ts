/** A short unique id for what the browser creates (« cand-lq3k2-x8f1a »). */
export function newId(prefix = "id"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
