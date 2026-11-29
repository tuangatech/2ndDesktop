// Drawing operations to SVG text (pure), for the preview picture of the concept (`npm run street:preview`). It follows the
// painter of the farm house (scenes/farmhouse/art/draw.js): the same operations, the same meaning of alpha, gradient and
// glow. The scene itself will paint with a canvas; this file only makes the picture that can be looked at in a browser.

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const num = (v) => +Number(v).toFixed(2);

/**
 * @param {Array<{ops: object[]}>} pictures  back to front
 * @param {{width: number, height: number}} size  the design space
 * @returns {string}
 */
export function picturesToSvg(pictures, size) {
  const defs = [];
  const body = [];
  let ids = 0;

  const fillOf = (fill, alpha) => {
    if (typeof fill === 'string')
      return `fill="${fill}"${alpha < 1 ? ` fill-opacity="${alpha}"` : ''}`;
    const id = `g${ids++}`;
    const stops = fill.stops
      .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`)
      .join('');
    defs.push(
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${num(fill.y0)}" x2="0" y2="${num(fill.y1)}">${stops}</linearGradient>`,
    );
    return `fill="url(#${id})"${alpha < 1 ? ` fill-opacity="${alpha}"` : ''}`;
  };
  const strokeOf = (op, alpha) =>
    `stroke="${op.stroke}" stroke-width="${num(op.width ?? 1)}" stroke-linejoin="round" stroke-linecap="${op.cap ?? 'butt'}"${alpha < 1 ? ` stroke-opacity="${alpha}"` : ''}`;

  const emit = (op, out) => {
    const alpha = op.alpha ?? 1;
    const fill = op.fill ? fillOf(op.fill, alpha) : 'fill="none"';
    const stroke = op.stroke ? ` ${strokeOf(op, alpha)}` : '';
    if (op.t === 'rect') {
      const r = op.rx ? ` rx="${op.rx}"` : '';
      out.push(
        `<rect x="${op.x}" y="${op.y}" width="${op.w}" height="${op.h}"${r} ${fill}${stroke}/>`,
      );
    } else if (op.t === 'ellipse') {
      out.push(`<ellipse cx="${op.x}" cy="${op.y}" rx="${op.rx}" ry="${op.ry}" ${fill}${stroke}/>`);
    } else if (op.t === 'path') {
      out.push(`<path d="${esc(op.d)}" ${fill}${stroke}/>`);
    } else if (op.t === 'glow') {
      const id = `g${ids++}`;
      const a = op.alpha;
      defs.push(
        `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${op.x} ${op.y}) scale(${op.rx} ${op.ry})">` +
          `<stop offset="0" stop-color="${op.colour}" stop-opacity="${a}"/>` +
          `<stop offset="0.5" stop-color="${op.colour}" stop-opacity="${num(a * 0.55)}"/>` +
          `<stop offset="1" stop-color="${op.colour}" stop-opacity="0"/></radialGradient>`,
      );
      out.push(
        `<rect x="${num(op.x - op.rx)}" y="${num(op.y - op.ry)}" width="${num(op.rx * 2)}" height="${num(op.ry * 2)}" fill="url(#${id})"/>`,
      );
    } else if (op.t === 'clip') {
      const id = `c${ids++}`;
      defs.push(
        `<clipPath id="${id}"><ellipse cx="${op.x}" cy="${op.y}" rx="${op.rx}" ry="${op.ry}"/></clipPath>`,
      );
      out.push(`<g clip-path="url(#${id})">`);
      for (const inner of op.ops) emit(inner, out);
      out.push('</g>');
    } else {
      throw new Error(`unknown drawing operation ${op.t}`);
    }
  };

  for (const picture of pictures) for (const op of picture.ops) emit(op, body);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size.width} ${size.height}" width="${size.width}" height="${size.height}">` +
    `<defs>${defs.join('')}</defs>${body.join('\n')}</svg>`
  );
}
