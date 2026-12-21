/**
 * Artwork switch.
 *
 * TheSportsDB and football-data.org do not clear third-party club or league
 * artwork for public use, so a public release has to ship without it. Flip
 * HIDE_CRESTS to true and every crest and emblem is replaced by the Arabic
 * initial placeholder. The localStorage key lets us check the look in a
 * browser without rebuilding.
 */
export const HIDE_CRESTS = false;

export function crestsHidden() {
  if (HIDE_CRESTS) return true;
  try {
    return localStorage.getItem('rf-hide-crests') === '1';
  } catch {
    return false;
  }
}
