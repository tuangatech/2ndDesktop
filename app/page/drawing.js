// Drawing resolution rules.
// The page never draws more pixels than 1600 x 900, in a window as on the desktop, and the browser scales the canvas
// up. Every megapixel costs about 21 MB in the graphics process; 1600 x 900 looks almost the same as 1920 x 1080. In a
// window the cap only matters on a high-density display: the largest window (1200 x 800) at 2x would draw 3.8 million
// pixels and measured 443 MB on the Mac (DEC-148), against 333 MB at the default size.
export const MAX_DRAWING_PIXELS = 1600 * 900;

export function drawingResolution(cssWidth, cssHeight, devicePixelRatio) {
  const cap = Math.sqrt(MAX_DRAWING_PIXELS / Math.max(1, cssWidth * cssHeight));
  return Math.min(devicePixelRatio, cap);
}
