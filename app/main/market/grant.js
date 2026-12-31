// Who may have the quotes (DEC-249), read from the manifest of a scene, never asked from its code: a scene that declares the
// data kind `quotes@1` in its `scene.json`. The connector asks only while such a scene is active, and only its page is given
// the table with the holdings.

/** @param {{capabilities?: {data?: unknown}}|null|undefined} manifest */
export function hasQuotesGrant(manifest) {
  const data = manifest?.capabilities?.data;
  return Array.isArray(data) && data.includes('quotes@1');
}
