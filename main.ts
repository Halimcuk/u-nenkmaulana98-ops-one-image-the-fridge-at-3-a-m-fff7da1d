// The 3 A.M. Tribunal - one PNG, Node stdlib only, deterministic.
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024, H = 1024;
const px = new Uint8Array(W * H * 3);
type C = [number, number, number];
const NAVY: C = [18, 32, 64], INK: C = [24, 24, 48], WHITE: C = [250, 250, 246];
const PINK: C = [255, 92, 168], PINKD: C = [222, 52, 128], CREAM: C = [255, 238, 205];
const CHOC: C = [112, 62, 38], BROWN: C = [146, 84, 48], BROWND: C = [104, 54, 30];
const YELLOW: C = [255, 214, 64], CHEESE: C = [255, 190, 46], RED: C = [226, 48, 64];
const TEAL: C = [38, 110, 140], SKY: C = [150, 214, 235], GREEN: C = [72, 170, 92];

function set(x: number, y: number, c: C) {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
function blend(x: number, y: number, c: C, a: number) {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = px[i] * (1 - a) + c[0] * a;
  px[i + 1] = px[i + 1] * (1 - a) + c[1] * a;
  px[i + 2] = px[i + 2] * (1 - a) + c[2] * a;
}
function rect(x: number, y: number, w: number, h: number, c: C) {
  for (let j = Math.max(0, y | 0); j < Math.min(H, y + h); j++)
    for (let i = Math.max(0, x | 0); i < Math.min(W, x + w); i++) set(i, j, c);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: C) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) set(x, y, c);
    }
}
function ring(cx: number, cy: number, rx: number, ry: number, t: number, c: C) {
  ellipse(cx, cy, rx, ry, c);
}
function disc(cx: number, cy: number, r: number, c: C) { ellipse(cx, cy, r, r, c); }
function outlinedEllipse(cx: number, cy: number, rx: number, ry: number, fill: C, t = 7) {
  ellipse(cx, cy, rx + t, ry + t, INK);
  ellipse(cx, cy, rx, ry, fill);
}
function poly(pts: [number, number][], c: C) {
  let minY = 1e9, maxY = -1e9;
  for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  for (let y = Math.floor(minY); y <= maxY; y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y))
        xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (let x = Math.ceil(xs[k]); x <= xs[k + 1]; x++) set(x, y, c);
  }
}
function line(x1: number, y1: number, x2: number, y2: number, t: number, c: C) {
  const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1) * 2;
  for (let i = 0; i <= n; i++)
    disc(x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n, t / 2, c);
}
function outlinedPoly(pts: [number, number][], fill: C, t = 7) {
  poly(pts, fill);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    line(a[0], a[1], b[0], b[1], t, INK);
  }
}
function rrect(x: number, y: number, w: number, h: number, r: number, c: C) {
  rect(x + r, y, w - 2 * r, h, c);
  rect(x, y + r, w, h - 2 * r, c);
  disc(x + r, y + r, r, c); disc(x + w - r, y + r, r, c);
  disc(x + r, y + h - r, r, c); disc(x + w - r, y + h - r, r, c);
}
function outlinedRRect(x: number, y: number, w: number, h: number, r: number, fill: C, t = 7) {
  rrect(x - t, y - t, w + 2 * t, h + 2 * t, r + t, INK);
  rrect(x, y, w, h, r, fill);
}

// 5x7 bitmap font, only glyphs this picture needs
const FONT: Record<string, string[]> = {
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "0": [".###.", "#..##", "#.#.#", "##..#", "#...#", "#...#", ".###."],
  ":": [".....", "..#..", "..#..", ".....", "..#..", "..#..", "....."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
};
function text(s: string, cx: number, y: number, scale: number, c: C) {
  const w = s.length * 6 * scale - scale;
  let x = cx - w / 2;
  for (const ch of s) {
    const g = FONT[ch] || FONT[" "];
    for (let r = 0; r < 7; r++)
      for (let col = 0; col < 5; col++)
        if (g[r][col] === "#") rect(x + col * scale, y + r * scale, scale, scale, c);
    x += 6 * scale;
  }
}
function eyes(cx: number, cy: number, gap: number, r: number, lookX = 0, lookY = 0) {
  for (const s of [-1, 1]) {
    outlinedEllipse(cx + s * gap, cy, r, r * 1.25, WHITE, 4);
    disc(cx + s * gap + lookX, cy + lookY, r * 0.42, INK);
    disc(cx + s * gap + lookX + 3, cy + lookY - 4, r * 0.14, WHITE);
  }
}
function mouthO(cx: number, cy: number, r: number) {
  outlinedEllipse(cx, cy, r, r * 1.3, [90, 30, 40], 4);
}

// ---- fridge interior ----
for (let y = 0; y < H; y++) {
  const t = y / H;
  const c: C = [16 + 26 * (1 - t), 52 + 58 * (1 - t), 92 + 70 * (1 - t)];
  rect(0, y, W, 1, c);
}
// cold glow from the fridge lamp
for (let y = 40; y < 900; y++) {
  const half = 90 + (y - 40) * 0.52;
  for (let x = 512 - half; x < 512 + half; x += 2) blend(x, y, [255, 236, 170], 0.10);
}
// frame + door edge
rect(0, 0, W, 34, [10, 22, 48]); rect(0, H - 34, W, 34, [10, 22, 48]);
rect(0, 0, 34, H, [10, 22, 48]); rect(W - 34, 0, 34, H, [10, 22, 48]);
rect(34, 34, W - 68, 8, SKY);
// lamp
outlinedRRect(452, 44, 120, 34, 16, [255, 240, 180], 6);
disc(512, 61, 12, YELLOW);

// shelves
function shelf(y: number) {
  rect(52, y, 920, 16, WHITE);
  rect(52, y + 16, 920, 10, [120, 170, 200]);
  rect(52, y - 6, 920, 6, INK);
}
shelf(408);
shelf(884);

// ---- clock: 3:00 ----
outlinedEllipse(138, 150, 78, 78, WHITE, 8);
for (let k = 0; k < 12; k++) {
  const a = (k * Math.PI) / 6;
  disc(138 + Math.sin(a) * 62, 150 - Math.cos(a) * 62, k % 3 === 0 ? 6 : 3, NAVY);
}
line(138, 150, 138, 96, 11, INK);          // minute hand up
line(138, 150, 186, 150, 13, RED);         // hour hand at 3
disc(138, 150, 9, INK);
text("3:00", 138, 244, 5, WHITE);

// ---- egg jury in their carton (upper shelf, left) ----
outlinedPoly([[238, 408], [262, 332], [512, 332], [536, 408]], [196, 150, 104], 7);
for (let i = 0; i < 5; i++) line(292 + i * 48, 340, 282 + i * 52, 402, 5, [150, 108, 70]);
const eggX = [310, 388, 466];
eggX.forEach((ex, i) => {
  outlinedEllipse(ex, 300, 42, 56, [255, 246, 226], 6);
  eyes(ex, 292, 15, 11, i === 1 ? 4 : 3, 5); // all staring down-right at the accused
  mouthO(ex, 330, 9);
  line(ex - 24, 262, ex - 8, 254, 6, INK);    // shocked brows
  line(ex + 24, 262, ex + 8, 254, 6, INK);
});

// ---- milk-carton judge with a spoon gavel (upper shelf, centre-right) ----
outlinedPoly([[596, 408], [596, 236], [646, 168], [706, 168], [756, 236], [756, 408]], WHITE, 8);
poly([[596, 236], [646, 168], [706, 168], [756, 236]], SKY);
line(596, 236, 756, 236, 7, INK);
line(676, 168, 676, 236, 6, INK);
rect(596, 352, 160, 56, TEAL);              // judge's robe band
line(596, 352, 756, 352, 6, INK);
eyes(676, 278, 24, 15, 5, 6);               // stern glare at the meatball
line(636, 248, 666, 260, 9, INK);           // angry brows
line(716, 248, 686, 260, 9, INK);
line(652, 326, 700, 326, 8, INK);           // flat stern mouth
// raised arm + spoon gavel, mid-bang
line(748, 330, 826, 252, 20, WHITE);
line(748, 330, 826, 252, 20, WHITE);
disc(830, 248, 17, WHITE);
line(830, 248, 884, 176, 13, [176, 190, 205]); // spoon handle
outlinedEllipse(896, 158, 30, 42, [205, 220, 235], 6); // spoon bowl = gavel head
for (const [mx, my] of [[848, 120], [896, 96], [944, 122]] as [number, number][])
  line(mx, my, mx + (mx - 896) * 0.35, my - 26, 7, YELLOW); // bang marks

// ---- cheese wedge pointing at the accused (upper shelf, right) ----
outlinedPoly([[846, 408], [846, 300], [972, 408]], CHEESE, 8);
disc(880, 376, 15, [232, 158, 28]); disc(916, 392, 11, [232, 158, 28]);
disc(872, 332, 10, [232, 158, 28]);
eyes(886, 348, 16, 11, 4, 6);
mouthO(886, 382, 8);
// pointing arm down toward the meatball
line(932, 392, 898, 452, 17, CHEESE);
disc(896, 458, 15, CHEESE);
line(896, 458, 884, 492, 11, CHEESE);       // accusing finger

// ---- the birthday cake, one slice stolen (lower shelf, left) ----
// plate
outlinedEllipse(292, 872, 238, 34, [205, 228, 245], 7);
// body
rect(104, 640, 376, 224, CREAM);
rect(104, 640, 376, 224, CREAM);
rect(104, 712, 376, 34, CHOC);              // chocolate layer
rect(104, 790, 376, 30, PINK);              // jam layer
line(104, 640, 104, 864, 9, INK); line(480, 640, 480, 864, 9, INK);
line(104, 864, 480, 864, 9, INK);
// top with pink frosting
outlinedEllipse(292, 640, 188, 62, PINK, 8);
// frosting drips down the front
for (const [dx, len] of [[130, 44], [196, 66], [268, 40], [336, 60], [404, 42]] as [number, number][]) {
  rrect(dx, 646, 34, len, 16, PINK);
}
// cherries that survived
for (const cx of [168, 248, 330]) {
  disc(cx, 612, 20, INK); disc(cx, 612, 16, RED); disc(cx - 6, 604, 5, WHITE);
  line(cx, 596, cx + 12, 572, 5, GREEN);
}
// the missing slice: a wedge of fridge-dark cut clean out of the cake,
// with the exposed layer edges showing along the cut face
const BG: C = [30, 78, 122];
poly([[480, 600], [384, 640], [480, 864]], BG);
poly([[384, 640], [480, 600], [480, 640]], BG);
// exposed cut face: thin crumb strip hugging the diagonal, layers visible
poly([[384, 640], [404, 640], [480, 830], [480, 864]], [255, 246, 224]);
poly([[424, 706], [442, 706], [480, 792], [480, 820]], CHOC);
poly([[452, 782], [466, 782], [480, 812], [480, 830]], PINK);
line(384, 640, 480, 864, 8, INK);
// crumbs where the slice was dragged away
for (const [cx, cy, r] of [[500, 856, 9], [528, 866, 7], [486, 838, 6]] as [number, number, number][])
  disc(cx, cy, r, PINK);
// sticky note on the cake
outlinedRRect(138, 716, 196, 138, 6, YELLOW, 6);
rect(138, 716, 196, 26, [240, 190, 40]);
text("DO NOT", 236, 752, 4, INK);
text("EAT!", 236, 788, 4, RED);
text("- DAD", 236, 824, 4, INK);

// ---- pink frosting footprints: cake -> meatball ----
const prints: [number, number, number][] = [
  [528, 836, -0.35], [588, 862, 0.3], [646, 834, -0.35],
];
for (const [fx, fy, tilt] of prints) {
  for (let y = -34; y <= 34; y++)
    for (let x = -20; x <= 20; x++) {
      const rx = x * Math.cos(tilt) - y * Math.sin(tilt);
      const ry = x * Math.sin(tilt) + y * Math.cos(tilt);
      if ((x / 20) ** 2 + (y / 34) ** 2 <= 1) set(fx + rx, fy + ry, PINK);
    }
  for (const toe of [-16, 0, 16]) disc(fx + toe, fy - 44, 9, PINK);
}

// ---- the accused: a trembling meatball, frosting on its face ----
// tremble marks
for (const [tx, ty, s] of [[612, 640, -1], [606, 720, -1], [936, 640, 1], [942, 720, 1]] as [number, number, number][]) {
  line(tx, ty - 34, tx + s * 16, ty, 8, SKY);
  line(tx + s * 16, ty, tx, ty + 34, 8, SKY);
}
outlinedEllipse(776, 728, 138, 132, BROWN, 9);
// meatball texture speckles
for (const [sx, sy] of [[700, 660], [852, 652], [676, 760], [868, 780], [760, 836], [716, 812], [836, 716]] as [number, number][])
  disc(sx, sy, 11, BROWND);
// guilty face: eyes darting back at the cake, wobbly mouth
eyes(776, 700, 42, 26, -11, -4);
line(712, 664, 754, 644, 10, INK);          // worried brows, inner ends up
line(840, 664, 798, 644, 10, INK);
for (let i = 0; i < 5; i++)                 // wobbly guilty mouth
  line(736 + i * 20, 788 + (i % 2 ? -9 : 9), 756 + i * 20, 788 + (i % 2 ? 9 : -9), 9, INK);
// the evidence: pink frosting smeared round its mouth and cheek
ellipse(776, 782, 74, 40, PINK);
ellipse(700, 748, 34, 26, PINK);
ellipse(858, 760, 28, 22, PINK);
disc(726, 820, 15, PINK); disc(826, 824, 13, PINK);
for (let i = 0; i < 5; i++)                 // redraw wobbly mouth over frosting
  line(736 + i * 20, 788 + (i % 2 ? -9 : 9), 756 + i * 20, 788 + (i % 2 ? 9 : -9), 9, [120, 24, 70]);
// a cherry still stuck on its head
disc(812, 592, 24, INK); disc(812, 592, 19, RED); disc(804, 583, 6, WHITE);
line(812, 574, 828, 546, 6, GREEN);
// sweat drops flying off
for (const [sx, sy] of [[640, 596], [916, 592], [664, 540]] as [number, number][]) {
  poly([[sx, sy - 26], [sx - 15, sy + 12], [sx + 15, sy + 12]], SKY);
  disc(sx, sy + 10, 15, SKY);
}
// little feet in pink frosting socks
outlinedEllipse(716, 866, 42, 20, PINK, 6);
outlinedEllipse(842, 866, 42, 20, PINK, 6);

// ---- PNG encode (own encoder, zlib deflate) ----
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0;
  Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "entry.png"), png);
console.log(`wrote ${path.join(outDir, "entry.png")} ${png.length} bytes`);
