const escape = (text: string): string =>
  text.replace(
    /[&<>"']/g,
    (one) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[one] ?? one
  );

/**
 * A page that plays a video or a sound. The buttons are ours: a phone's own offer to save it, or play
 * it full screen in a window of its own, where screenshots work.
 */
export function playerPage(
  url: string,
  isVideo: boolean,
  { ink, paper }: { ink: string; paper: string }
): string {
  const tag = isVideo ? "video" : "audio";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src https:">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>
html, body { margin: 0; height: 100%; background: transparent; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none }
body { display: flex; flex-direction: column; justify-content: center }
video { flex: 1; min-height: 0; width: 100% }
#bar { display: flex; align-items: center; gap: 14px; padding: 16px 20px 24px }
button { flex: none; width: 52px; height: 52px; border: 0; border-radius: 26px; background: ${ink}; color: ${paper} }
svg { display: block; margin: auto; fill: currentColor }
input { flex: 1; min-width: 0; height: 44px; accent-color: ${ink} }
</style></head><body>
<${tag} id="it" src="${escape(url)}" preload="metadata" playsinline disablepictureinpicture disableremoteplayback></${tag}>
<div id="bar"><button id="go" aria-label="Play"></button><input id="at" type="range" min="0" max="1000" value="0" aria-label="How far in"></div>
<script>
const it = document.getElementById("it"), go = document.getElementById("go"), at = document.getElementById("at");
const say = (what) => window.ReactNativeWebView && window.ReactNativeWebView.postMessage(what);
const look = () => {
  go.setAttribute("aria-label", it.paused ? "Play" : "Pause");
  go.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="' + (it.paused ? "M8 5v14l11-7z" : "M6 5h4v14H6zM14 5h4v14h-4z") + '"/></svg>';
};
const turn = () => (it.paused ? it.play().catch(() => undefined) : it.pause());
go.onclick = turn;
if (${isVideo}) it.onclick = turn;
it.onplay = it.onpause = it.onended = look;
it.ontimeupdate = () => { if (it.duration > 0) at.value = (it.currentTime / it.duration) * 1000; };
at.oninput = () => { if (it.duration > 0) it.currentTime = (at.value / 1000) * it.duration; };
it.onloadedmetadata = () => say("shown");
it.onerror = () => say("failed");
look();
</script></body></html>`;
}
