// Writes src/components/chat/pdf-page.ts: the page that draws a chat's PDFs inside Cadence, with Mozilla's
// pdf.js (Apache-2.0) in it whole. Phones are handed the file by the app; the page itself can't reach the
// internet (its Content-Security-Policy). Run it after a pdfjs-dist upgrade: node scripts/generate-pdf-page.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BUILD = join(ROOT, "node_modules/pdfjs-dist/legacy/build");
const { version } = JSON.parse(
  readFileSync(join(ROOT, "node_modules/pdfjs-dist/package.json"), "utf8")
);

/** Code kept as text in the page: nothing in it may look like the end of a script. */
const code = (file) => {
  const text = readFileSync(join(BUILD, file), "utf8").replace(/^\/\/# sourceMappingURL=.*$/m, "");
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
<script type="text/plain" id="reader">${code("pdf.min.mjs")}</script>
<script type="text/plain" id="worker">${code("pdf.worker.min.mjs")}</script>
<script>(${viewer.toString()})()</script>
</body>
</html>`;

writeFileSync(
  join(ROOT, "src/components/chat/pdf-page.ts"),
  `// Made by scripts/generate-pdf-page.mjs. Don't change it by hand.
// Holds pdf.js ${version}, Copyright Mozilla Foundation, Apache License 2.0 (http://www.apache.org/licenses/LICENSE-2.0).
export const PDF_PAGE: string = ${JSON.stringify(html)};
`
);
