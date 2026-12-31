// Who may have the quotes (DEC-249), read from the manifest of a scene, never asked from its code: a scene that declares the
// data kind `quotes@1` in its `scene.json`. The connector asks only while such a scene is active, and only its page is given
// the table with the holdings.

/** @param {{capabilities?: {data?: unknown}}|null|undefined} manifest */
export function hasQuotesGrant(manifest) {
  const data = manifest?.capabilities?.data;
  return Array.isArray(data) && data.includes('quotes@1');
}

// The share counts are the owner's money, so declaring `quotes@1` is not enough for them: only the bundled board is given
// them. A list by id, so that a scene from outside cannot ask for them, once such scenes can load.
const HOLDINGS_SCENES = new Set(['market']);

/** @param {string} id  the scene id */
export const maySeeHoldings = (id) => HOLDINGS_SCENES.has(id);
