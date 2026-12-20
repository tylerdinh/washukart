/**
 * @fileoverview Reads WashU Kart's GoatCounter stats through its API.
 */

const SITE = process.env.GOATCOUNTER_SITE || 'washukart';

/**
 * Every path's visitor count between two times, following the "more" flag.
 * @param {string} token GoatCounter API key with read access to stats.
 * @param {!Date} start
 * @param {!Date} end
 * @return {!Promise<!Array<{path: string, path_id: number, count: number}>>}
 */
export async function allHits(token, start, end) {
  const hits = [];
  for (;;) {
    const url = new URL(`https://${SITE}.goatcounter.com/api/v0/stats/hits`);
    url.searchParams.set('start', start.toISOString());
    url.searchParams.set('end', end.toISOString());
    url.searchParams.set('limit', '100');
    // Paths already fetched, as one comma-separated list (a repeated
    // parameter keeps only its first value).
    if (hits.length) url.searchParams.set('exclude_paths', hits.map((h) => h.path_id).join(','));
    const res = await fetch(url, {headers: {'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json'}});
    if (!res.ok) throw new Error(`GoatCounter ${res.status}: ${await res.text()}`);
    const body = await res.json();
    const seen = new Set(hits.map((h) => h.path_id));
    const fresh = body.hits.filter((h) => !seen.has(h.path_id));
    hits.push(...fresh);
    if (!body.more || !fresh.length) return hits;
    // The API allows four requests a second.
    await new Promise((r) => setTimeout(r, 300));
  }
}
