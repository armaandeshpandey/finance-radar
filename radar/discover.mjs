// The watchlist: every board in config/boards.json, plus the board behind every link in config/links.json.
// To follow another employer, paste the link of any of its postings into config/links.json.
import { readFileSync } from 'node:fs';
import { tierOf } from './lib/classify.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../config/${p}`, import.meta.url), 'utf8'));

export async function discover({ adapters, log = console.error }) {
  const platforms = adapters.filter((a) => a.kind === 'platform' && typeof a.instanceFromUrl === 'function');
  const found = new Map();
  for (const b of read('boards.json')) found.set(b.key, b);
  for (const [company, url] of read('links.json')) {
    let hit = null;
    for (const a of platforms) {
      try { const inst = a.instanceFromUrl(url, company); if (inst?.key) { hit = { ...inst, a: a.id, company }; break; } } catch { /* not this system */ }
    }
    if (!hit) { log(`links.json: no reader for ${company} ${url}`); continue; }
    found.set(hit.key, { ...found.get(hit.key), ...hit, seed: true });
  }
  const instances = [...found.values()].map((i) => ({ ...i, tier: tierOf(i.company), hot: true })).sort((x, y) => (x.key < y.key ? -1 : 1));
  const byAdapter = {};
  for (const i of instances) byAdapter[i.a] = (byAdapter[i.a] || 0) + 1;
  log(`watchlist: ${instances.length} boards ${JSON.stringify(byAdapter)}`);
  return { v: 1, generatedAt: Date.now(), instances, byAdapter };
}

export async function buildPay() { return {}; } // Levels.fyi only covers tech pay

const DEAD_CODES = new Set([401, 403, 404, 410, 422]);
/** A board that has only failed with "gone" codes for days is retired, not retried forever. */
export function isDead(h, now = Date.now()) {
  if (!h || !h.fails) return false;
  if (!h.ok && h.fails >= 10) return true;
  if (h.fails < 5 || !DEAD_CODES.has(h.code)) return false;
  return now - (h.ok || 0) > 3 * 86_400_000;
}
