/**
 * @fileoverview Anonymous GoatCounter events. Page views are counted by the
 * script tag in index.html; this records everything else.
 */

/**
 * Records an anonymous GoatCounter event, if the counter has loaded.
 * @param {string} name Event name; must not start with '/'.
 * @param {string=} title
 */
export function track(name, title = name) {
  if (window.goatcounter && window.goatcounter.count) {
    window.goatcounter.count({path: name, title, event: true});
  }
}
