// Writes the pages that draw a chat's files inside Cadence: src/components/chat/pdf-page.ts, with Mozilla's
// pdf.js (Apache-2.0) in it whole, and office-page.ts for Word and Excel, with docx-preview (Apache-2.0),
// JSZip (MIT) and scripts/file-pages/office.js. The app hands them the file; the pages themselves can't
// reach the internet (their Content-Security-Policy). Run it after changing one of those, or upgrading:
// node scripts/generate-file-pages.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PDF = "node_modules/pdfjs-dist/legacy/build";
const versionOf = (name) =>
  JSON.parse(readFileSync(join(ROOT, "node_modules", name, "package.json"), "utf8")).version;

/** Code kept as text in the page: nothing in it may look like the end of a script. */
const code = (file) => {
  const text = readFileSync(join(ROOT, file), "utf8").replace(/^\/\/# sourceMappingURL=.*$/m, "");
  return text.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "\\x3C!--");
};

/** Runs in the page. `add` is called with each piece of the file, then `show`. */
function viewer() {
  const say = (what) => window.ReactNativeWebView?.postMessage(what);
  const asModule = (id) =>
    URL.createObjectURL(
      new Blob([document.getElementById(id).textContent], { type: "text/javascript" })
    );
  const pieces = [];
  window.add = (piece) => void pieces.push(piece);
  window.show = async () => {
    try {
      const pdfjs = await import(asModule("reader"));
      pdfjs.GlobalWorkerOptions.workerSrc = asModule("worker");
      const all = atob(pieces.join(""));
      pieces.length = 0;
      const data = new Uint8Array(all.length);
      for (let i = 0; i < all.length; i++) data[i] = all.charCodeAt(i);
      const pdf = await pdfjs.getDocument({ data, isEvalSupported: false, enableXfa: false })
        .promise;
      const pages = document.getElementById("pages");
      const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
      const width = pages.clientWidth;
      /** Drawn as it nears the screen, and let go once it's far: a long PDF would fill the memory. */
      const draw = async (box, number) => {
        const page = await pdf.getPage(number);
        const flat = page.getViewport({ scale: 1 });
        box.style.aspectRatio = `${flat.width} / ${flat.height}`;
        if (!box.near) return;
        // Sharper than the screen, for looking closer, up to what a phone can hold.
        const wanted = (width / flat.width) * Math.min(3, (window.devicePixelRatio || 1) * 1.5);
        const most = Math.sqrt(8e6 / (flat.width * flat.height));
        const viewport = page.getViewport({ scale: Math.min(wanted, most) });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        await page.render({ canvas, viewport }).promise;
        if (box.near) box.replaceChildren(canvas);
        page.cleanup();
      };
      const watch = new IntersectionObserver(
        (seen) => {
          for (const { target, isIntersecting } of seen) {
            if (target.near === isIntersecting) continue;
            target.near = isIntersecting;
            if (isIntersecting) draw(target, target.number).catch(() => undefined);
            else target.replaceChildren();
          }
        },
        { rootMargin: "150% 0px" }
      );
      for (let number = 1; number <= pdf.numPages; number++) {
        const box = document.createElement("div");
        box.number = number;
        box.setAttribute("role", "img");
        box.setAttribute("aria-label", `Page ${number} of ${pdf.numPages}`);
        box.style.aspectRatio = `${first.width} / ${first.height}`;
        pages.append(box);
        watch.observe(box);
      }
      say("shown");
    } catch (error) {
      say(error?.name === "PasswordException" ? "locked" : "failed");
    }
  };
  say("ready");
}

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src blob: data:; font-src blob: data:">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5">
<title>PDF</title>
<style>
html, body { margin: 0; background: transparent; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none }
#pages { display: grid; gap: 10px; padding: 0 10px 40px }
#pages div { background: white; border-radius: 4px; overflow: hidden }
canvas { display: block; width: 100%; height: 100% }
</style>
</head>
<body>
<div id="pages"></div>
<script type="text/plain" id="reader">${code(`${PDF}/pdf.min.mjs`)}</script>
<script type="text/plain" id="worker">${code(`${PDF}/pdf.worker.min.mjs`)}</script>
<script>(${viewer.toString()})()</script>
</body>
</html>`;

writeFileSync(
  join(ROOT, "src/components/chat/pdf-page.ts"),
  `// Made by scripts/generate-file-pages.mjs. Don't change it by hand.
// Holds pdf.js ${versionOf("pdfjs-dist")}, Copyright Mozilla Foundation, Apache License 2.0 (http://www.apache.org/licenses/LICENSE-2.0).
export const PDF_PAGE: string = ${JSON.stringify(html)};
`
);

const office = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; font-src blob: data:">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5">
<title>File</title>
<style>
html, body { margin: 0; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-text-size-adjust: none }
.word { padding: 0 10px 40px }
.word section { background: white; color: black; box-sizing: border-box; border-radius: 6px; margin-bottom: 14px; padding: 24px 18px !important; overflow-x: auto; overflow-wrap: break-word }
.word img, .word svg { max-width: 100%; height: auto }
.excel { background: white; color: black; font: 14px/1.4 system-ui, sans-serif }
.excel table { border-collapse: separate; border-spacing: 0 }
.excel td, .excel th { border: solid #ddd; border-width: 0 1px 1px 0; padding: 6px 10px; max-width: 280px; white-space: pre-wrap; overflow-wrap: anywhere; min-width: 34px; vertical-align: bottom; text-align: left }
.excel th { background: #f4f4f4; color: #666; font-weight: 500; font-size: 12px; text-align: center; position: sticky; left: 0; top: 0 }
.excel thead th { z-index: 1 }
.excel thead th:first-child { z-index: 2 }
.excel p { margin: 0; padding: 18px; color: #666; position: sticky; left: 0; width: fit-content }
#tabs { display: flex; gap: 8px; overflow-x: auto; position: sticky; left: 0; width: 100vw; box-sizing: border-box; padding: 0 12px }
#tabs button { flex: none; min-height: 44px; margin: 8px 0; border: 0; border-radius: 22px; padding: 0 18px; background: #eee; color: black; font: 600 14px system-ui, sans-serif }
#tabs button[aria-pressed=true] { background: black; color: white }
</style>
</head>
<body>
<div id="tabs"></div>
<div id="file"></div>
<script>${code("node_modules/jszip/dist/jszip.min.js")}</script>
<script>${code("node_modules/docx-preview/dist/docx-preview.min.js")}</script>
<script>${code("scripts/file-pages/office.js")}</script>
</body>
</html>`;

writeFileSync(
  join(ROOT, "src/components/chat/office-page.ts"),
  `// Made by scripts/generate-file-pages.mjs. Don't change it by hand.
// Holds docx-preview ${versionOf("docx-preview")}, Copyright Volodymyr Baydalka, Apache License 2.0 (http://www.apache.org/licenses/LICENSE-2.0),
// and JSZip ${versionOf("jszip")}, Copyright Stuart Knightley and others, MIT License (https://github.com/Stuk/jszip/blob/main/LICENSE.markdown).
export const OFFICE_PAGE: string = ${JSON.stringify(office)};
`
);
