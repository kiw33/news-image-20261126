// make.fun entry: news-image-20261126 — the world news of Thursday 26 November 2026.
//
// Draws one 1024x1024 PNG summarising six stories from Thursday 26 November
// 2026, using only the Node 22 standard library: a hand-rolled pixel canvas,
// a 5x7 bitmap font drawn from glyph tables below, and a minimal PNG encoder
// (zlib deflate + CRC32). No downloads, no network, no randomness, no input
// files, no environment reads. Every run writes byte-identical output.
//
// Stories (all first reported on 26 November 2026):
//   1. North Korea's Kim calls for wider deployment of tactical nuclear weapons.
//   2. US proposes new tariffs on factory overcapacity; Nasdaq falls almost 4%.
//   3. Ukraine says it struck a major Russian air base, damaging five planes.
//   4. A second US judge blocks Trump's order curtailing birthright citizenship.
//   5. Lebanon plans a second international airport, to bring growth to the north.
//   6. Bangladesh raises the minimum wage for garment workers by 36%.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const W = 1024;
const H = 1024;
const BG: [number, number, number] = [14, 27, 46];
const PANEL: [number, number, number] = [255, 255, 255];
const INK: [number, number, number] = [17, 17, 17];
const MUTED: [number, number, number] = [70, 70, 70];
const GOLD: [number, number, number] = [245, 179, 1];

type RGB = [number, number, number];

// ---------------------------------------------------------------------------
// Pixel canvas: a plain RGB buffer with small filled-shape primitives.
// ---------------------------------------------------------------------------

class Canvas {
  readonly buf: Uint8Array = new Uint8Array(W * H * 3);

  constructor() {
    this.fillRect(0, 0, W, H, BG);
  }

  setPixel(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    this.buf[i] = c[0];
    this.buf[i + 1] = c[1];
    this.buf[i + 2] = c[2];
  }

  fillRect(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
    for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) {
      for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
        this.setPixel(x, y, c);
      }
    }
  }

  // Bresenham line, one pixel wide.
  line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      this.setPixel(x, y, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }

  // A thick line: stamp small squares along the Bresenham path.
  thickLine(x0: number, y0: number, x1: number, y1: number, w: number, c: RGB): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    const half = Math.floor(w / 2);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps);
      const y = Math.round(y0 + ((y1 - y0) * i) / steps);
      this.fillRect(x - half, y - half, x + half, y + half, c);
    }
  }

  fillCircle(cx: number, cy: number, r: number, c: RGB): void {
    this.fillEllipse(cx, cy, r, r, c);
  }

  circle(cx: number, cy: number, r: number, w: number, c: RGB): void {
    for (let a = 0; a < 360; a += 1) {
      const rad = (a * Math.PI) / 180;
      const x = Math.round(cx + r * Math.cos(rad));
      const y = Math.round(cy + r * Math.sin(rad));
      this.fillRect(x - Math.floor(w / 2), y - Math.floor(w / 2),
        x + Math.floor(w / 2), y + Math.floor(w / 2), c);
    }
  }

  fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
    for (let y = -ry; y <= ry; y++) {
      const span = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
      for (let x = -span; x <= span; x++) {
        this.setPixel(cx + x, cy + y, c);
      }
    }
  }

  // Scanline polygon fill for a list of [x, y] vertices.
  fillPolygon(pts: Array<[number, number]>, c: RGB): void {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, y] of pts) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    for (let y = Math.ceil(minY); y <= Math.floor(maxY); y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[(i + 1) % pts.length];
        if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
          xs.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.ceil(xs[k]); x <= Math.floor(xs[k + 1]); x++) {
          this.setPixel(x, y, c);
        }
      }
    }
  }

  // Rounded rectangle: plain fill plus corner circles, edges squared off.
  roundedRect(x0: number, y0: number, x1: number, y1: number, r: number, c: RGB): void {
    this.fillRect(x0 + r, y0, x1 - r, y1, c);
    this.fillRect(x0, y0 + r, x1, y1 - r, c);
    this.fillCircle(x0 + r, y0 + r, r, c);
    this.fillCircle(x1 - r, y0 + r, r, c);
    this.fillCircle(x0 + r, y1 - r, r, c);
    this.fillCircle(x1 - r, y1 - r, r, c);
  }
}

// ---------------------------------------------------------------------------
// Minimal PNG encoder: filter-0 scanlines, zlib deflate, CRC32 chunks.
// ---------------------------------------------------------------------------

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcData = new Uint8Array(4 + data.length);
  crcData.set(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc32(crcData));
  return out;
}

function encodePng(canvas: Canvas): Buffer {
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(canvas.buf.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = new Uint8Array(13);
  const iv = new DataView(ihdr.buffer);
  iv.setUint32(0, W);
  iv.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const idat = deflateSync(raw, { level: 9 });
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', new Uint8Array(idat)),
    pngChunk('IEND', new Uint8Array(0)),
  ];
  return Buffer.concat(parts.map((p) => Buffer.from(p)));
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font: each glyph is 7 rows of 5 bits (MSB = leftmost column).
// Uppercase letters, digits and the punctuation the copy needs.
// ---------------------------------------------------------------------------

const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  '0': [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  '1': [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  '2': [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  '3': [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  '4': [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  '5': [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  '6': [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  '7': [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  '8': [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  '9': [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ',': [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  ':': [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ';': [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  '-': [0, 0, 0, 0x1f, 0, 0, 0],
  '(': [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ')': [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  '/': [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  '%': [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
  '+': [0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0],
  '&': [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  '!': [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  '?': [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
};

function textWidth(text: string, scale: number): number {
  return text.length * 6 * scale - scale;
}

function drawText(cv: Canvas, text: string, x: number, y: number, scale: number, c: RGB): void {
  // The bitmap font carries capitals only, so all copy renders uppercase.
  const upper = text.toUpperCase();
  let cx = x;
  for (const ch of upper) {
    const glyph = FONT[ch] ?? FONT['?'];
    for (let row = 0; row < 7; row++) {
      const bits = glyph[row];
      for (let col = 0; col < 5; col++) {
        if (bits & (0x10 >> col)) {
          cv.fillRect(cx + col * scale, y + row * scale,
            cx + (col + 1) * scale - 1, y + (row + 1) * scale - 1, c);
        }
      }
    }
    cx += 6 * scale;
  }
}

// Greedy word wrap returning lines that fit maxW pixels at the given scale.
function wrap(text: string, scale: number, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const trial = cur ? cur + ' ' + w : w;
    if (textWidth(trial, scale) <= maxW) {
      cur = trial;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------------------
// Pictograms: one small drawn icon per story, inside a 96x96 box at (x, y).
// ---------------------------------------------------------------------------

type IconFn = (cv: Canvas, x: number, y: number) => void;

function drawRocket(cv: Canvas, x: number, y: number): void {
  const red: RGB = [217, 56, 30];
  const grey: RGB = [220, 220, 220];
  const blue: RGB = [46, 111, 219];
  cv.fillPolygon([[x + 48, y + 4], [x + 37, y + 26], [x + 59, y + 26]], red);
  cv.fillRect(x + 38, y + 26, x + 58, y + 76, grey);
  cv.fillCircle(x + 48, y + 44, 7, blue);
  cv.fillPolygon([[x + 38, y + 60], [x + 24, y + 84], [x + 38, y + 78]], red);
  cv.fillPolygon([[x + 58, y + 60], [x + 72, y + 84], [x + 58, y + 78]], red);
  cv.fillPolygon([[x + 43, y + 78], [x + 53, y + 78], [x + 48, y + 94]], [230, 92, 0]);
  cv.fillPolygon([[x + 45, y + 78], [x + 51, y + 78], [x + 48, y + 88]], GOLD);
}

function drawChartDown(cv: Canvas, x: number, y: number): void {
  const dark: RGB = [40, 40, 40];
  const red: RGB = [217, 56, 30];
  cv.thickLine(x + 14, y + 12, x + 14, y + 84, 4, dark);
  cv.thickLine(x + 14, y + 84, x + 88, y + 84, 4, dark);
  const pts: Array<[number, number]> = [
    [x + 18, y + 26], [x + 32, y + 34], [x + 46, y + 30], [x + 60, y + 52], [x + 76, y + 68],
  ];
  for (let i = 0; i + 1 < pts.length; i++) {
    cv.thickLine(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 5, red);
  }
  cv.fillPolygon(
    [[x + 76, y + 68], [x + 64, y + 64], [x + 72, y + 78]], red);
  cv.fillCircle(x + 18, y + 26, 4, red);
  cv.fillCircle(x + 46, y + 30, 4, red);
}

function drawBurstPlane(cv: Canvas, x: number, y: number): void {
  const dark: RGB = [40, 40, 40];
  const cx = x + 48;
  const cy = y + 62;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 16; i++) {
    const r = i % 2 === 0 ? 32 : 14;
    const a = (Math.PI * i) / 8 - Math.PI / 2;
    pts.push([Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a))]);
  }
  cv.fillPolygon(pts, [217, 56, 30]);
  cv.fillCircle(cx, cy, 10, GOLD);
  // Small jet above the blast.
  cv.fillRect(x + 30, y + 8, x + 66, y + 18, dark);
  cv.fillPolygon([[x + 66, y + 8], [x + 80, y + 14], [x + 66, y + 18]], dark);
  cv.fillPolygon([[x + 44, y + 8], [x + 52, y + 2], [x + 52, y + 8]], dark);
  cv.fillPolygon([[x + 44, y + 18], [x + 52, y + 18], [x + 52, y + 24]], dark);
}

function drawScales(cv: Canvas, x: number, y: number): void {
  const dark: RGB = [40, 40, 40];
  const gold: RGB = [201, 162, 39];
  cv.fillCircle(x + 48, y + 10, 5, gold);
  cv.thickLine(x + 48, y + 14, x + 48, y + 84, 5, dark);
  cv.thickLine(x + 20, y + 22, x + 76, y + 22, 5, dark);
  for (const px of [x + 24, x + 72]) {
    cv.line(px - 4, y + 22, px - 12, y + 48, dark);
    cv.line(px + 4, y + 22, px + 12, y + 48, dark);
    cv.fillPolygon([[px - 14, y + 48], [px + 14, y + 48], [px, y + 62]], gold);
  }
  cv.thickLine(x + 34, y + 86, x + 62, y + 86, 5, dark);
}

function drawTower(cv: Canvas, x: number, y: number): void {
  const grey: RGB = [120, 130, 140];
  const blue: RGB = [46, 111, 219];
  const dark: RGB = [40, 40, 40];
  cv.fillRect(x + 42, y + 34, x + 54, y + 86, grey);
  cv.fillRect(x + 32, y + 18, x + 64, y + 34, dark);
  cv.fillRect(x + 36, y + 22, x + 44, y + 30, blue);
  cv.fillRect(x + 52, y + 22, x + 60, y + 30, blue);
  cv.line(x + 48, y + 18, x + 48, y + 6, dark);
  cv.fillCircle(x + 48, y + 5, 3, [217, 56, 30]);
  cv.thickLine(x + 8, y + 88, x + 88, y + 88, 4, dark);
  cv.fillRect(x + 16, y + 80, x + 26, y + 84, GOLD);
  cv.fillRect(x + 44, y + 80, x + 54, y + 84, GOLD);
  cv.fillRect(x + 72, y + 80, x + 82, y + 84, GOLD);
}

function drawBanknote(cv: Canvas, x: number, y: number): void {
  const green: RGB = [31, 138, 91];
  const dark: RGB = [40, 40, 40];
  cv.fillRect(x + 14, y + 36, x + 82, y + 68, green);
  cv.fillRect(x + 20, y + 42, x + 76, y + 62, [255, 255, 255]);
  drawText(cv, '36%', x + 26, y + 46, 2, green);
  cv.thickLine(x + 48, y + 28, x + 48, y + 12, 5, dark);
  cv.fillPolygon([[x + 48, y + 4], [x + 38, y + 16], [x + 58, y + 16]], dark);
}

// ---------------------------------------------------------------------------
// The six panels.
// ---------------------------------------------------------------------------

interface Panel {
  title: string;
  accent: RGB;
  icon: IconFn;
  caption: string;
}

const PANELS: Panel[] = [
  {
    title: "KIM'S NUCLEAR PUSH",
    accent: [217, 56, 30],
    icon: drawRocket,
    caption: 'Kim Jong Un calls for wider deployment of tactical nuclear weapons.',
  },
  {
    title: 'US TARIFFS SINK MARKETS',
    accent: [46, 111, 219],
    icon: drawChartDown,
    caption: 'US proposes new tariffs on factory overcapacity; Nasdaq drops almost 4%.',
  },
  {
    title: 'UKRAINE HITS AIR BASE',
    accent: [123, 75, 214],
    icon: drawBurstPlane,
    caption: 'Kyiv says its strike on a major Russian air base damaged five planes.',
  },
  {
    title: 'BIRTHRIGHT ORDER BLOCKED',
    accent: [31, 138, 91],
    icon: drawScales,
    caption: "A second US judge blocks Trump's order curtailing birthright citizenship.",
  },
  {
    title: "LEBANON'S SECOND AIRPORT",
    accent: [201, 162, 39],
    icon: drawTower,
    caption: 'Lebanon plans a second international airport in the poorer north.',
  },
  {
    title: 'GARMENT PAY UP 36%',
    accent: [230, 92, 0],
    icon: drawBanknote,
    caption: 'Bangladesh raises the minimum wage for garment workers by 36%.',
  },
];

// ---------------------------------------------------------------------------
// Layout and entry point.
// ---------------------------------------------------------------------------

function buildImage(): Canvas {
  const cv = new Canvas();
  drawText(cv, 'THURSDAY 26 NOVEMBER 2026', 32, 22, 5, [255, 255, 255]);
  drawText(cv, 'THE WORLD IN ONE IMAGE - SIX STORIES FROM THE DAY', 32, 74, 3, GOLD);
  cv.fillRect(32, 122, W - 32, 125, GOLD);

  const px = 16;
  const py = 142;
  const pw = 488;
  const ph = 272;
  const gap = 16;
  for (let i = 0; i < PANELS.length; i++) {
    const panel = PANELS[i];
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = px + col * (pw + gap);
    const y = py + row * (ph + 12);
    cv.roundedRect(x, y, x + pw, y + ph, 10, PANEL);
    cv.fillRect(x + 10, y, x + pw - 10, y + 8, panel.accent);
    panel.icon(cv, x + 14, y + 22);
    const titleLines = wrap(panel.title, 4, pw - 150);
    let ty = y + 30;
    for (const line of titleLines.slice(0, 2)) {
      drawText(cv, line, x + 128, ty, 4, INK);
      ty += 36;
    }
    const capLines = wrap(panel.caption, 3, pw - 32);
    let cy = y + 138;
    for (const line of capLines.slice(0, 3)) {
      drawText(cv, line, x + 16, cy, 3, MUTED);
      cy += 28;
    }
    drawText(cv, `${i + 1} / 6`, x + pw - 64, y + ph - 28, 2, [150, 150, 150]);
  }

  drawText(cv, "DRAWN FROM THE DAY'S REPORTING - SEE SOURCES.MD", 32, 990, 2, [180, 190, 205]);
  return cv;
}

function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  const png = encodePng(buildImage());
  writeFileSync(join(outDir, 'entry.png'), png);
}

main();
