/**
 * The pages behind the buttons in Cadence's emails (convex/http.ts): each opens the app on the
 * right screen with what the link carries filled in. A page is the same for everyone: what's in
 * the link is read in the browser and shown as text only.
 */
export type OpenAppPage = {
  title: string;
  /** The app's screen: cadence://<screen>?email=…&code=… */
  screen: string;
  needsEmail: boolean;
  /** How to do it by hand, up to "this code:". */
  byHand: string;
};

const EMAIL = '<span id="email"></span>';

export const OPEN_APP_PAGES: Record<"/join" | "/setup" | "/confirm" | "/reset", OpenAppPage> = {
  "/join": {
    title: "Join Cadence",
    screen: "sign-up",
    needsEmail: true,
    byHand: `open Cadence yourself, tap "I have an invite", and enter ${EMAIL} with this code:`,
  },
  "/setup": {
    title: "Set up your team",
    screen: "sign-up",
    needsEmail: true,
    byHand: `open Cadence yourself, tap "I have an invite", and enter ${EMAIL} with this code:`,
  },
  "/confirm": {
    title: "Confirm your email",
    screen: "settings/confirm-email",
    needsEmail: false,
    byHand:
      "open Cadence yourself, go to Profile, Settings, Account, tap your email, and enter this code:",
  },
  "/reset": {
    title: "Reset your password",
    screen: "reset-password",
    needsEmail: true,
    byHand: `open Cadence yourself, tap Sign in, then "Forgot password?", and enter ${EMAIL} with this code:`,
  },
};

export function openAppPage({ title, screen, needsEmail, byHand }: OpenAppPage): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title>
<style>
:root{color-scheme:light dark;--page:#fefaf3;--text:#000;--muted:#5f594f}
@media (prefers-color-scheme:dark){:root{--page:#000;--text:#fefaf3;--muted:#a8a296}}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:var(--page);color:var(--text);font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
main{width:100%;max-width:400px;padding:32px 24px;box-sizing:border-box}
h1{margin:0 0 10px;font-size:30px;line-height:36px;letter-spacing:-.5px}
p{margin:0 0 24px;font-size:16px;line-height:24px;color:var(--muted);overflow-wrap:anywhere}
a{display:block;padding:16px;border-radius:999px;background:#3221fc;color:#fff;font-size:16px;font-weight:600;text-align:center;text-decoration:none}
#by-hand{margin:32px 0 0}
strong{display:block;margin-top:8px;color:var(--text);font-size:26px;letter-spacing:2px}
[hidden]{display:none}
</style>
</head>
<body>
<main>
<h1>${title}</h1>
<p id="intro">Open this on the phone that has Cadence on it.</p>
<a id="open" href="cadence://${screen}">Open Cadence</a>
<p id="by-hand" hidden>If it doesn't open, ${byHand}<strong id="code"></strong></p>
</main>
<script>
var given = new URLSearchParams(location.hash.slice(1));
var tidy = function (name) { return (given.get(name) || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 32); };
var email = given.get("email") || "", code = tidy("code"), proof = tidy("proof");
var hasEmail = email.length <= 254 && email.indexOf("@") > 0;
if (code.length === 8 && (hasEmail || !${String(needsEmail)})) {
  document.getElementById("open").href = "cadence://${screen}?code=" + code +
    (hasEmail ? "&email=" + encodeURIComponent(email) : "") + (proof ? "&proof=" + proof : "");
  if (document.getElementById("email")) document.getElementById("email").textContent = email;
  document.getElementById("code").textContent = code.slice(0, 4) + "-" + code.slice(4);
  document.getElementById("by-hand").hidden = false;
} else {
  document.getElementById("intro").textContent =
    "This link isn't complete. Open the button in your email again.";
}
</script>
</body>
</html>`;
}
