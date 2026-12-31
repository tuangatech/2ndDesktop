// Who may have the quotes (DEC-249), read from the manifest of a scene, never asked from its code. The connector asks only
// while the active scene declares the data kind `quotes@1` in its `scene.json`; a page is given the table only if its scene
// declares it and is also in the list below.

/** @param {{capabilities?: {data?: unknown}}|null|undefined} manifest */
export function hasQuotesGrant(manifest) {
  const data = manifest?.capabilities?.data;
  return Array.isArray(data) && data.includes('quotes@1');
}

// `quotes@1` comes with the holdings, and the share counts are the owner's money, so declaring it is not enough: only the
// bundled board is given it, prices and all. A list by id, so that a scene from outside cannot ask for it, once such scenes
// can load.
const HOLDINGS_SCENES = new Set(['market']);

/** @param {string} id  the scene id */
export const maySeeHoldings = (id) => HOLDINGS_SCENES.has(id);
