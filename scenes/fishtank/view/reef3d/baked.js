// The two rocks as they were built when the app was built (DEC-248, scripts/bake-reef.mjs): the same arrays `buildReef`
// gives, read back from a file instead of worked out again at every start of the tank. Pure, no drawing.
//
// The file is JSON: what each rock says about itself, and `bytes`, the arrays of both one after the other, deflated and
// written in base 64 (the page is served only a few kinds of file, app/main/scene-protocol.js).

/** The arrays of a rock, in the order they are written. `indices` is Uint16 or Uint32 (mesh.js `finish`). */
export const ARRAYS = ['positions', 'colors', 'flex', 'indices'];

export const TYPES = { Float32Array, Uint8Array, Uint16Array, Uint32Array };

function fromBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * @param {{rocks: Record<string, object>, bytes: string}} stored
 * @returns {Promise<{main: object, side: object}>}  what `buildReef` returns
 */
export async function unpackReef({ rocks, bytes }) {
  const packed = fromBase64(bytes);
  const inflated = new Response(
    new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')),
  );
  const all = await inflated.arrayBuffer();
  const reef = {};
  let at = 0;
  for (const [name, { arrays, ...rest }] of Object.entries(rocks)) {
    reef[name] = { ...rest };
    for (const key of ARRAYS) {
      const [type, length] = arrays[key];
      const size = length * TYPES[type].BYTES_PER_ELEMENT;
      // A copy of its own: the whole block is given back below, and a view would have to start on a multiple of four.
      reef[name][key] = new TYPES[type](all.slice(at, at + size));
      at += size;
    }
  }
  all.transfer?.(0);
  return reef;
}
