// Who may have the live weather (v0.3, V7c; DEC-94, docs/platform/02 section 11). The grant is read from the manifest of a scene,
// never asked from the scene's code: a scene that draws weather declares the data kind `weather@1` and `place: "coarse"` in its
// `scene.json`. The connector asks the provider only while the active scene has both, and only such a page is given the table. A
// scene that declares nothing is given the simulated world (docs/platform/01 section 10.2) and no request is made for it.

/**
 * @param {{capabilities?: {data?: unknown, place?: unknown}}|null|undefined} manifest  a scene's manifest as the registry read it
 * @returns {boolean}
 */
export function hasWeatherGrant(manifest) {
  const capabilities = manifest?.capabilities;
  return (
    Array.isArray(capabilities?.data) &&
    capabilities.data.includes('weather@1') &&
    capabilities.place === 'coarse'
  );
}

/**
 * Whether a scene is told the player's saved city: it declares `place: "coarse"`. Any other is given the default place.
 * @param {{capabilities?: {place?: unknown}}|null|undefined} manifest
 */
export const hasPlaceGrant = (manifest) => manifest?.capabilities?.place === 'coarse';
