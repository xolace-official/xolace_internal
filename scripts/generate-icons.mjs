// Draws Cadence's mark, the closing ring, in every version the app needs (assets/images/).
// Run it after changing the shape or a colour: node scripts/generate-icons.mjs
import { Buffer } from "node:buffer";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "images");

// The mark on a 100 × 100 square: a ring open on the right, and the dot that closes it.
const RING = 27;
const HALF_STROKE = 6.5;
const GAP = (48 * Math.PI) / 180;

const BLUE = [0x32, 0x21, 0xfc];
const WHITE = [0xff, 0xff, 0xff];
const CREAM = [0xfe, 0xfa, 0xf3];
const BLACK = [0, 0, 0];

/** The splash picture: only the dot the opening grows from (components/opening.tsx), 26 of its 180. */
const DOT_RADIUS = (13 / 180) * 100;
const dot = (x, y) => Math.hypot(x, y) - DOT_RADIUS;

/** How far a point (from the middle) is outside the mark; negative inside it. */
function ring(x, y) {
  const end = Math.hypot(x - RING, y);
  const angle = Math.abs(Math.atan2(y, x));
  const line =
    angle >= GAP
      ? Math.abs(Math.hypot(x, y) - RING)
      : Math.hypot(x - RING * Math.cos(GAP), Math.abs(y) - RING * Math.sin(GAP));
  return Math.min(end, line) - HALF_STROKE;
}

/** `background`: null leaves it see-through. `scale`: the mark's size next to the app icon's. */
function draw({ name, size, mark, background, scale = 1, distance = ring }) {
  const channels = background === null ? 4 : 3;
  const rows = Buffer.alloc(size * (size * channels + 1));
  const unit = 100 / size / scale;
  let at = 0;
  for (let py = 0; py < size; py++) {
    rows[at++] = 0;
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5 - size / 2) * unit;
      const y = (py + 0.5 - size / 2) * unit;
      const cover = Math.min(1, Math.max(0, 0.5 - distance(x, y) / unit));
      for (let i = 0; i < 3; i++) {
        rows[at++] =
          background === null
            ? mark[i]
            : Math.round(background[i] + (mark[i] - background[i]) * cover);
      }
      if (channels === 4) rows[at++] = Math.round(cover * 255);
    }
  }
  writeFileSync(join(OUT, name), png(size, channels, rows));
}

function png(size, channels, rows) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bits a channel
  header[9] = channels === 4 ? 6 : 2; // colour with or without transparency
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT, { recursive: true });
// iPhone. The App Store refuses a normal icon with transparency. In dark mode iOS puts its own
// dark background behind a see-through one; for a tinted home screen it colours a grey one.
draw({ name: "icon.png", size: 1024, mark: WHITE, background: BLUE });
draw({ name: "icon-dark.png", size: 1024, mark: CREAM, background: null });
draw({ name: "icon-tinted.png", size: 1024, mark: WHITE, background: BLACK });
// Android crops its icon to a circle or a square, so the mark stays well inside. The same picture
// is the themed (one-colour) icon.
draw({ name: "adaptive-icon.png", size: 1024, mark: WHITE, background: null, scale: 0.66 });
draw({ name: "notification-icon.png", size: 96, mark: WHITE, background: null, scale: 1.25 });
// While the app opens.
draw({ name: "splash-icon.png", size: 1024, mark: BLACK, background: null, distance: dot });
draw({ name: "splash-icon-dark.png", size: 1024, mark: CREAM, background: null, distance: dot });
