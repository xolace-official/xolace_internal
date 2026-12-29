// Draws the picture at the top of each email (convex/lib/emailTemplates.ts) and writes them all to
// convex/lib/emailArt.ts, which the server hands out at /email/<name>.png. Mail apps don't show
// SVG, so they're PNGs. Run it after changing one: node scripts/generate-email-art.mjs
import { Buffer } from "node:buffer";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import CanvasKitInit from "canvaskit-wasm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BLUE = "#3221fc";
const DEEP = "#1c0fc4";
const PALE = "#5a4cff";
const WHITE = "#ffffff";

const CK = await CanvasKitInit({
  locateFile: (file) => join(ROOT, "node_modules/canvaskit-wasm/bin", file),
});

let canvas;
function paint(color, { stroke = 0, alpha = 1, dash } = {}) {
  const p = new CK.Paint();
  p.setAntiAlias(true);
  p.setColor(CK.multiplyByAlpha(CK.parseColorString(color), alpha));
  if (stroke > 0) {
    p.setStyle(CK.PaintStyle.Stroke);
    p.setStrokeWidth(stroke);
    p.setStrokeCap(CK.StrokeCap.Round);
    p.setStrokeJoin(CK.StrokeJoin.Round);
  }
  if (dash) p.setPathEffect(CK.PathEffect.MakeDash(dash));
  return p;
}
const circle = (x, y, r, color, options) => canvas.drawCircle(x, y, r, paint(color, options));
const path = (d, color, options) =>
  canvas.drawPath(CK.Path.MakeFromSVGString(d), paint(color, options));
const box = (x, y, w, h, r) =>
  canvas.drawRRect(CK.RRectXY(CK.XYWHRect(x, y, w, h), r, r), paint(WHITE));
function at(x, y, scale, draw) {
  canvas.save();
  canvas.translate(x, y);
  canvas.scale(scale, scale);
  draw();
  canvas.restore();
}

/** The closing ring (scripts/generate-icons.mjs), 67 across. */
function mark(color) {
  path("M18.07 20.06 A27 27 0 1 1 18.07 -20.06", color, { stroke: 13 });
  circle(27, 0, 6.5, color);
}
function person(x, y, r, fill, ink) {
  at(x, y, r, () => {
    circle(0, 0, 1, fill);
    circle(0, -0.2, 0.27, ink);
    path("M-0.5 0.56 C-0.5 0.1 0.5 0.1 0.5 0.56 Z", ink);
  });
}
function check(x, y) {
  at(x, y, 1, () => {
    circle(0, 0, 25, BLUE);
    circle(0, 0, 20, WHITE);
    path("M-8.5 0.5 L-2.5 6.5 L9 -6", BLUE, { stroke: 4.5 });
  });
}
function lock(shackle) {
  path(shackle, WHITE, { stroke: 13 });
  box(-52, -22, 104, 82, 20);
  at(0, 19, 0.62, () => mark(BLUE));
}

const ART = {
  invite() {
    circle(0, 0, 40, WHITE);
    at(0, 0, 0.62, () => mark(BLUE));
    person(-97, -56, 22, WHITE, BLUE);
    person(-86, 72, 18, PALE, WHITE);
    person(92, -64, 18, PALE, WHITE);
    at(108, 30, 1, () => {
      circle(0, 0, 25, DEEP);
      circle(0, 0, 24, WHITE, { stroke: 2, dash: [3, 6] });
      path("M-8 0 H8 M0 -8 V8", WHITE, { stroke: 3.5 });
    });
  },
  // Three people, the head in front.
  team() {
    person(-62, 8, 34, PALE, WHITE);
    person(62, 8, 34, PALE, WHITE);
    circle(0, 0, 56, BLUE);
    person(0, 0, 48, WHITE, BLUE);
    at(38, 38, 0.8, () => check(0, 0));
  },
  confirm() {
    box(-72, -48, 144, 100, 16);
    path("M-58 -30 L-8 10 Q0 16 8 10 L58 -30", BLUE, { stroke: 6 });
    check(66, 46);
  },
  reset() {
    lock("M-28 -18 V-42 A28 28 0 0 1 26 -52");
  },
  changed() {
    lock("M-28 -18 V-38 A28 28 0 0 1 28 -38 V-18");
    check(52, 54);
  },
};

/** One PNG; `draw` works in the size it's shown at, and the picture is twice that. */
function png(width, height, draw) {
  const surface = CK.MakeSurface(width * 2, height * 2);
  canvas = surface.getCanvas();
  canvas.clear(CK.TRANSPARENT);
  canvas.scale(2, 2);
  draw();
  return Buffer.from(surface.makeImageSnapshot().encodeToBytes()).toString("base64");
}

const WIDTH = 600;
const HEIGHT = 236;
const out = {};
for (const [name, draw] of Object.entries(ART)) {
  out[name] = png(WIDTH, HEIGHT, () => {
    canvas.drawPaint(paint(BLUE));
    at(WIDTH / 2, 112, 1.25, () => {
      for (const r of [70, 112, 158, 208, 262, 320]) {
        circle(0, 0, r, WHITE, { stroke: 1.5, alpha: 0.16 });
      }
    });
    // The rings fade out at the top, where the email's own blue row (the logo) meets the picture.
    const fade = paint(BLUE);
    fade.setShader(
      CK.Shader.MakeLinearGradient(
        [0, 0],
        [0, 70],
        [CK.parseColorString(BLUE), CK.multiplyByAlpha(CK.parseColorString(BLUE), 0)],
        null,
        CK.TileMode.Clamp
      )
    );
    canvas.drawRect(CK.XYWHRect(0, 0, WIDTH, 70), fade);
    at(WIDTH / 2, 112, 1.25, draw);
  });
}

const lines = Object.entries(out).map(([name, data]) => `  ${name}: "${data}",`);
writeFileSync(
  join(ROOT, "convex/lib/emailArt.ts"),
  `// Made by scripts/generate-email-art.mjs: don't edit. Each picture is a PNG in base64.
export const EMAIL_ART = {
${lines.join("\n")}
} as const;
`
);
for (const [name, data] of Object.entries(out)) console.log(name, data.length);
