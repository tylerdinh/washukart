/**
 * @fileoverview Small settings and records kept in the browser. Browsers
 * that block storage throw on every use, so the game plays on without it.
 */

/**
 * @param {string} key
 * @return {?string}
 */
export function load(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * @param {string} key
 * @param {(string|number)} value
 */
export function save(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Blocked or full: it lasts only for this visit.
  }
}
