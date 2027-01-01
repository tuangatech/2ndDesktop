// The drawing of the board, in the design space of layout.js. The panels and the lines are one picture, painted with the
// canvas (which smooths a line; the app's renderer does not multisample) and painted again when the figures change. The
// words are Text objects above it, made once and filled again, so a redraw adds nothing.
import { Container, Sprite, Text, Texture } from 'pixi.js';
import { makePicture } from '../../shared/picture/paint.js';
import { rasterize } from '../../shared/picture/raster.js';
import {
  arrowPercent,
  direction,
  hourMarks,
  money,
  signedMoney,
  signedPercent,
} from './figures.js';
import { BOARD, MAIN, MONTH, tileRect } from './layout.js';

const INK = { text: '#e6edf3', muted: '#7d8a9a', up: '#3fb68b', down: '#e5646e' };
const PANEL = { fill: '#121922', line: '#1f2a37', grid: '#1a2430' };
// Portfolio, then the two references: checked to stay distinct for colour-blind readers.
export const LINES = ['#338ced', '#d28e05', '#e24d8b'];
const AMBER = '#d9a23a';
const DIM = 0.5; // the values of a board that has had no answer for a while
const inkOf = (change) => [INK.down, INK.muted, INK.up][direction(change) + 1];

/** SVG path text through the points. */
const through = (points) =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');

export function createView(renderer) {
  const root = new Container();
  const picture = new Sprite();
  root.addChild(picture);
  let ops = [];
  let resolution = 1;
  let painted = null; // what the picture shows now: its resolution and operations
  let paints = 0;

  // The canvas paints the operations, and the picture takes the place of the last one. The same figures again (an answer with
  // nothing new in it) paint nothing: a picture at a large resolution is tens of megabytes to make and to free.
  const paint = () => {
    const drawn = `${resolution}|${JSON.stringify(ops)}`;
    if (drawn === painted) return;
    painted = drawn;
    paints++;
    const strip = { x: 0, y: 0, width: BOARD.width, height: BOARD.height, resolution };
    const old = picture.texture;
    picture.texture = rasterize(makePicture(strip, ops), renderer);
    picture.width = BOARD.width;
    picture.height = BOARD.height;
    if (old !== Texture.EMPTY) old.destroy(true);
  };

  // Text objects by key: made at first use, hidden when a redraw leaves them out.
  const texts = new Map();
  let used = new Set();
  const write = (key, x, y, value, { size = 18, ink = INK.text, bold = false, align = 0 } = {}) => {
    let text = texts.get(key);
    if (!text) {
      text = new Text({ text: '', style: { fontFamily: 'Nunito' }, resolution });
      texts.set(key, text);
      root.addChild(text);
    }
    text.style.fontSize = size;
    text.style.fontWeight = bold ? '600' : '400';
    text.style.fill = ink;
    text.text = value;
    text.anchor.set(align, 0.5);
    text.position.set(x, y);
    text.visible = true;
    used.add(key);
    return text;
  };

  const panel = ({ x, y, width, height }) =>
    ops.push({ t: 'rect', x, y, w: width, h: height, rx: 8, fill: PANEL.fill, stroke: PANEL.line });

  const path = (points, stroke, width) =>
    ops.push({ t: 'path', d: through(points), stroke, width });

  const rule = (x, y, width, stroke) =>
    path(
      [
        [x, y],
        [x + width, y],
      ],
      stroke,
      1,
    );

  const dashed = (x, y, width) => {
    let d = '';
    for (let at = x; at < x + width; at += 8) d += `M${at} ${y.toFixed(1)}h3`;
    ops.push({ t: 'path', d, stroke: INK.muted, width: 1, alpha: 0.6 });
  };

  /** The height of `value` in a box that spans from `lo` to `hi`. */
  const level = (box, lo, hi, value) =>
    box.y + box.height - ((value - lo) / (hi - lo)) * box.height;

  /** Values as points across `box`; `share` is the part of the width covered. */
  const points = (values, box, lo, hi, share = 1) =>
    values.map((value, i) => [
      box.x + (box.width * share * i) / Math.max(1, values.length - 1),
      level(box, lo, hi, value),
    ]);

  const range = (series) => {
    const all = [0, ...series.flat()];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const pad = (hi - lo || 1) * 0.1;
    return [lo - pad, hi + pad];
  };

  /** Gridlines with their percent labels beside them, and the dashed line of 0%. */
  function axis(name, box, lo, hi, side = 'right') {
    const step = [0.25, 0.5, 1, 2, 5, 10, 20].find((s) => (hi - lo) / s <= 6) ?? 50;
    const first = Math.ceil(lo / step);
    for (let n = first; n * step <= hi; n += 1) {
      const y = level(box, lo, hi, n * step);
      if (n === 0) dashed(box.x, y, box.width);
      else rule(box.x, y, box.width, PANEL.grid);
      const label = n === 0 ? '0%' : signedPercent(n * step, step < 1 ? 2 : 0);
      const ink = n === 0 ? INK.text : INK.muted;
      const left = side === 'left';
      const x = left ? box.x - 10 : box.x + box.width + 10;
      write(`${name}-y${n - first}`, x, y, label, { size: 14, ink, align: left ? 1 : 0 });
    }
  }

  function drawMain(model, amounts, note, day) {
    panel(MAIN);
    const own = model.portfolio;
    const series = [
      own && {
        name: 'My portfolio',
        short: 'Portfolio',
        sub: `${own.count} holdings`,
        ...own.today,
      },
      ...model.references.map((r) => ({ ...r, name: r.symbol, short: r.symbol, sub: r.name })),
    ];
    // A reference steps aside when the figures before it are long, the portfolio's amounts above all.
    let clear = 0;
    series.forEach((line, i) => {
      if (!line) return;
      const x = Math.max(MAIN.x + 24 + i * 400, clear);
      ops.push({ t: 'rect', x, y: MAIN.y + 30, w: 22, h: 5, rx: 2.5, fill: LINES[i] });
      const name = write(`name${i}`, x + 34, MAIN.y + 32, line.name, { size: 22, bold: true });
      // The portfolio's worth follows its name; the holdings (or a reference's full name) come after.
      const worth = amounts && line.gain !== undefined;
      const value = worth
        ? write('worth', name.x + name.width + 14, MAIN.y + 32, money(own.value), { size: 22 })
        : name;
      const sub = write(`sub${i}`, value.x + value.width + 12, MAIN.y + 34, line.sub, {
        size: 17,
        ink: INK.muted,
      });
      const ink = inkOf(line.change);
      const big = write(`change${i}`, x + 34, MAIN.y + 76, arrowPercent(line.change), {
        size: 42,
        bold: true,
        ink,
      });
      let end = Math.max(sub.x + sub.width, big.x + big.width);
      if (worth) {
        // The change in money beside its percent, in the same colour, on the same baseline.
        const amount = write(
          'amount',
          big.x + big.width + 18,
          MAIN.y + 82,
          signedMoney(line.gain),
          {
            size: 26,
            ink,
          },
        );
        end = Math.max(end, amount.x + amount.width);
      }
      clear = end + 40;
    });
    // Where the portfolio's figures would stand.
    if (note) write('message', MAIN.x + 24, MAIN.y + 76, note, { size: 19 });
    write('note', MAIN.x + MAIN.width - 24, MAIN.y + 32, `${day}, from the previous close`, {
      ink: INK.muted,
      align: 1,
    });

    // The percent labels at the left: the right is for the names at the ends of the lines, which reach it at the close.
    const box = {
      x: MAIN.x + 84,
      y: MAIN.y + 122,
      width: MAIN.width - 194,
      height: MAIN.height - 166,
    };
    const [lo, hi] = range(series.map((line) => line?.values ?? []));
    axis('main', box, lo, hi, 'left');
    for (const [at, label] of hourMarks(model.hours)) {
      const align = at === 0 ? 0 : at === 1 ? 1 : 0.5;
      const style = { size: 14, ink: INK.muted, align };
      write(`hour${label}`, box.x + box.width * at, box.y + box.height + 22, label, style);
    }
    // The references first, the portfolio on top.
    const ends = [];
    for (let i = series.length - 1; i >= 0; i -= 1) {
      if (!series[i]) continue;
      const at = points(series[i].values, box, lo, hi, model.share);
      path(at, LINES[i], i === 0 ? 3.4 : 2.2);
      const [x, y] = at[at.length - 1];
      ops.push({ t: 'ellipse', x, y, rx: 5, ry: 5, fill: LINES[i], stroke: PANEL.fill, width: 2 });
      ends.push({ i, x, y });
    }
    // A name at the end of each line, at least 22 units apart.
    let above = -Infinity;
    for (const end of ends.sort((a, b) => a.y - b.y)) {
      above = Math.max(end.y, above + 22);
      write(`end${end.i}`, end.x + 14, above, series[end.i].short, { size: 17, bold: true });
    }
  }

  function drawMonth(model, amounts, day) {
    panel(MONTH);
    const own = model.portfolio?.month;
    const title = 'My portfolio · last 30 days';
    write('monthTitle', MONTH.x + 24, MONTH.y + 32, title, { size: 20, bold: true });
    if (!own) return;
    const style = { size: 30, bold: true, ink: inkOf(own.change), align: 1 };
    write('monthChange', MONTH.x + MONTH.width - 24, MONTH.y + 32, arrowPercent(own.change), style);
    if (amounts) {
      const gain = signedMoney(own.gain);
      write('monthGain', MONTH.x + MONTH.width - 24, MONTH.y + 58, gain, {
        size: 16,
        ink: INK.muted,
        align: 1,
      });
    }
    const box = {
      x: MONTH.x + 24,
      // The change in money under the percent takes a line of the room above the chart.
      y: MONTH.y + (amounts ? 86 : 72),
      width: MONTH.width - 100,
      height: MONTH.height - (amounts ? 130 : 116),
    };
    const [lo, hi] = range([own.values]);
    axis('month', box, lo, hi);
    const at = points(own.values, box, lo, hi);
    const zero = level(box, lo, hi, 0).toFixed(1);
    const under = `${through(at)} L${box.x + box.width} ${zero} L${box.x} ${zero} Z`;
    ops.push({ t: 'path', d: under, fill: LINES[0], alpha: 0.1 });
    path(at, LINES[0], 2.6);
    const dates = [...model.dates, day];
    [0, 1, 2, 3].forEach((n) => {
      const label = dates[Math.round((n * (dates.length - 1)) / 3)];
      write(`date${n}`, box.x + (box.width * n) / 3, box.y + box.height + 22, label, {
        size: 14,
        ink: INK.muted,
        align: n === 0 ? 0 : n === 3 ? 1 : 0.5,
      });
    });
  }

  function drawTile(tile, i, share, amounts) {
    const rect = tileRect(i);
    panel(rect);
    write(`symbol${i}`, rect.x + 14, rect.y + 24, tile.symbol, { size: 20, bold: true });
    const right = rect.x + rect.width - 14;
    const change = tile.missing ? '—' : arrowPercent(tile.change);
    const ink = tile.missing ? INK.muted : inkOf(tile.change);
    write(`tile${i}`, right, rect.y + 24, change, { ink, bold: true, align: 1 });
    if (tile.missing) return;
    if (amounts) {
      // What it is worth under the symbol, the change in money under the percent.
      write(`worth${i}`, rect.x + 14, rect.y + 46, money(tile.value), { size: 14, ink: INK.muted });
      const gain = signedMoney(tile.gain);
      write(`gain${i}`, right, rect.y + 46, gain, { size: 14, ink: INK.muted, align: 1 });
    }
    const top = amounts ? 58 : 44;
    const box = {
      x: rect.x + 14,
      y: rect.y + top,
      width: rect.width - 28,
      height: rect.height - top - 10,
    };
    const [lo, hi] = range([tile.values]);
    dashed(box.x, level(box, lo, hi, 0), box.width);
    path(points(tile.values, box, lo, hi, share), inkOf(tile.change), 2);
  }

  return {
    root,
    show(model, { amounts, status, day, stale = false, warn = false, note = null }) {
      ops = [];
      used = new Set();
      write('title', MAIN.x, 36, 'MARKET BOARD', { size: 24, bold: true });
      const ink = stale || warn ? AMBER : INK.muted;
      write('status', BOARD.width - 24, 36, status, { size: 19, ink, align: 1 });
      drawMain(model, amounts, note, day);
      drawMonth(model, amounts, day);
      model.tiles.forEach((tile, i) => drawTile(tile, i, model.share, amounts));
      for (const [key, text] of texts) {
        if (!used.has(key)) text.visible = false;
        text.alpha = stale && key !== 'title' && key !== 'status' ? DIM : 1;
      }
      picture.alpha = stale ? DIM : 1;
      paint();
    },
    // As sharp as the board has been large on the screen. It is only ever raised, because every new resolution makes new
    // textures for the words, which a row of resizes would pile up.
    sharpen(value) {
      if (value <= resolution) return;
      resolution = value;
      for (const text of texts.values()) text.resolution = value;
      paint();
    },
    visibleTexts: () => [...texts.values()].filter((t) => t.visible).map((t) => t.text),
    /** How many times the picture was made (a test). */
    paints: () => paints,
    dispose() {
      if (picture.texture !== Texture.EMPTY) picture.texture.destroy(true);
    },
  };
}
