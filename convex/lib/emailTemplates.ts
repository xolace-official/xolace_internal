import type { EMAIL_ART } from "./emailArt";
import { escapeHtml } from "./html";
import { formatInviteCode } from "./inviteCodes";

/**
 * The emails Cadence sends, all in one design (the team's choice, 29 Dec 2026): a blue picture, a
 * title, a line or two, one button, details, the code, and why they got it. Built from tables and
 * inline styles, because Outlook and Gmail ignore most of the rest; phones get the few rules in
 * the <style>. The logo and name in the blue row are separate from the picture, so they show even
 * when it doesn't load. Each also has a plain-text version.
 *
 * A button can't open the app straight from a mail app, so it goes to a small page on the
 * deployment that does (lib/openAppPage.ts). What the app needs travels after the link's "#",
 * which a browser never sends to a server, so a code is never in anyone's logs.
 */

/** Who emails come from, as people see it. */
export const SENDER_NAME = "Cadence";

/**
 * The logo, on the team's Cloudinary: white for the blue row, blue for the grey footer (there the
 * link also trims the empty space around it and shrinks it to four times the size it's shown at).
 */
const WHITE_LOGO =
  "https://res.cloudinary.com/dnucdwa71/image/upload/v1798514256/notification-icon_zgfsni.png";
const BLUE_LOGO =
  "https://res.cloudinary.com/dnucdwa71/image/upload/e_trim/w_88/v1798514445/splash-icon_w3rm6q.png";

export type Email = { subject: string; text: string; html: string };

function link(siteUrl: string, page: string, given: Record<string, string>): string {
  const pairs = Object.entries(given).map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  return `${siteUrl}/${page}#${pairs.join("&")}`;
}

/** An admin invited someone. `proof` is only ever in this link: using it confirms their email. */
export function inviteEmail(invite: {
  siteUrl: string;
  email: string;
  title: string;
  code: string;
  proof: string;
  /** e.g. "12 January 2027" */
  until: string;
  /** The admin who invited them; none for an invite made by the seed. */
  invitedBy: string | null;
}): Email {
  const { siteUrl, email, code, proof, invitedBy } = invite;
  return build(siteUrl, {
    art: "invite",
    subject: "You're invited to Cadence",
    title: "Join your team",
    intro: `${invitedBy === null ? "You're invited" : `${invitedBy} invited you`} to Cadence, where your team plans its work and sees it through.`,
    button: { label: "Join Cadence", url: link(siteUrl, "join", { email, code, proof }) },
    facts: [
      ...(invitedBy === null ? [] : [["Invited by", invitedBy] as const]),
      ["You join as", invite.title],
      ["Works until", invite.until],
    ],
    code,
    why: `You're getting this because ${invitedBy ?? "your team"} invited this address. Not expecting it? You can ignore it.`,
  });
}

/** A new team's head (or the next one of a team in use), invited by whoever runs Cadence. */
export function headEmail(invite: {
  siteUrl: string;
  email: string;
  teamName: string;
  /** The team is new, so they set it up first. */
  isNew: boolean;
  code: string;
  proof: string;
  until: string;
}): Email {
  const { siteUrl, email, teamName, isNew, code, proof, until } = invite;
  return build(siteUrl, {
    art: "team",
    subject: isNew ? `Set up ${teamName} on Cadence` : `You're the new head of ${teamName}`,
    title: isNew ? "Set up your team" : "Lead your team",
    intro: isNew
      ? `${teamName} has a place on Cadence, and you're its head. Add your details, then bring your people in.`
      : `${teamName} plans its work on Cadence, and you're its new head. Join to take over.`,
    button: {
      label: isNew ? `Set up ${teamName}` : "Join Cadence",
      url: link(siteUrl, isNew ? "setup" : "join", { email, code, proof }),
    },
    facts: [
      ["Team", teamName],
      ["You join as", "Head"],
      ["Works until", until],
    ],
    code,
    why: "You're getting this because this address was given for the head of the team. Not you? You can ignore it.",
  });
}

/** Whoever is to run Cadence itself, invited from the CLI (teams:inviteSuperAdmin). */
export function superAdminEmail(invite: {
  siteUrl: string;
  email: string;
  code: string;
  proof: string;
  until: string;
}): Email {
  const { siteUrl, email, code, proof, until } = invite;
  return build(siteUrl, {
    art: "team",
    subject: "Your account to run Cadence",
    title: "Run Cadence",
    intro:
      "You're the super admin of Cadence. You create the teams, choose who leads each one, and can pause or close them.",
    button: { label: "Set up your account", url: link(siteUrl, "join", { email, code, proof }) },
    facts: [
      ["You join as", "Super admin"],
      ["Works until", until],
    ],
    code,
    why: "You're getting this because this address was given for whoever runs Cadence. Not you? You can ignore it.",
  });
}

/** To a team's head, when whoever runs Cadence pauses or closes it. `closesOn`: closing, for good then. */
export function teamStoppedEmail({
  siteUrl,
  teamName,
  closesOn,
}: {
  siteUrl: string;
  teamName: string;
  closesOn?: string;
}): Email {
  const isClosing = closesOn !== undefined;
  return build(siteUrl, {
    art: "team",
    subject: `${teamName} is ${isClosing ? "closing" : "paused"} on Cadence`,
    title: isClosing ? "Your team is closing" : "Your team is paused",
    intro: isClosing
      ? `Nobody on ${teamName} can use Cadence from today. On ${closesOn}, everything your team wrote is erased for good, accounts too.`
      : `Nobody on ${teamName} can use Cadence for now. Nothing is lost: it all comes back when the team starts again.`,
    facts: [["Team", teamName], ...(isClosing ? ([["Erased on", closesOn]] as const) : [])],
    alert: isClosing
      ? `Keep your work: open Cadence and tap Get a copy of everything, before ${closesOn}.`
      : undefined,
    why: `You're getting this because you're the head of ${teamName}. Not expecting it? Ask whoever set your team up on Cadence.`,
  });
}

export function confirmEmail({
  siteUrl,
  code,
  hours,
}: {
  siteUrl: string;
  code: string;
  hours: number;
}): Email {
  return build(siteUrl, {
    art: "confirm",
    subject: "Confirm your email",
    title: "Confirm your email",
    intro:
      "Tap the button so we know this address is yours. It keeps your account safe, and lets you reset your password.",
    button: { label: "Confirm email", url: link(siteUrl, "confirm", { code }) },
    code,
    codeNote: `Works once, for ${hours} hours.`,
    why: "You're getting this because someone joined Cadence with this address. Not you? You can ignore it.",
  });
}

export function resetEmail({
  siteUrl,
  email,
  code,
  hours,
}: {
  siteUrl: string;
  email: string;
  code: string;
  hours: number;
}): Email {
  return build(siteUrl, {
    art: "reset",
    subject: "Reset your password",
    title: "Reset your password",
    intro: "We got a request to reset your Cadence password. Tap the button to choose a new one.",
    button: { label: "Choose a new password", url: link(siteUrl, "reset", { email, code }) },
    code,
    codeNote: `Works once, for ${hours} hours.`,
    why: "Didn't ask for this? You can ignore it, and your password stays the same.",
  });
}

export function passwordChangedEmail({ siteUrl, when }: { siteUrl: string; when: string }): Email {
  return build(siteUrl, {
    art: "changed",
    subject: "Your password was changed",
    title: "Password changed",
    intro: "Your new password is ready to use. If this was you, there's nothing more to do.",
    facts: [
      ["When", when],
      ["Other phones", "Signed out"],
    ],
    alert: "Wasn't you? Tell an admin on your team straight away.",
    why: "We always email you when your password changes.",
  });
}

/** `until`: the last day they can sign in and keep it. */
export function accountDeletedEmail({ siteUrl, until }: { siteUrl: string; until: string }): Email {
  return build(siteUrl, {
    art: "changed",
    subject: "Your Cadence account was deleted",
    title: "Account deleted",
    intro: `Changed your mind? Open Cadence, sign in and tap Keep my account, any time until the end of ${until}.`,
    facts: [["Gone for good after", until]],
    alert: "Wasn't you? Sign in, keep your account and change your password straight away.",
    why: "We always email you when your account is deleted.",
  });
}

type Content = {
  art: keyof typeof EMAIL_ART;
  subject: string;
  title: string;
  intro: string;
  button?: { label: string; url: string };
  facts?: (readonly [string, string])[];
  alert?: string;
  /** As stored, without its dash. */
  code?: string;
  codeNote?: string;
  why: string;
};

const CODE_LABEL = "Button not working? Type this code in the app.";
const FONT =
  "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';

function build(siteUrl: string, content: Content): Email {
  const { subject, title, intro, button, facts = [], alert, codeNote, why } = content;
  const code = content.code === undefined ? undefined : formatInviteCode(content.code);

  const text = [
    title,
    intro,
    button && `${button.label}: ${button.url}`,
    facts.map(([name, value]) => `${name}: ${value}`).join("\n"),
    code && `${CODE_LABEL}\n${code}${codeNote === undefined ? "" : `\n${codeNote}`}`,
    alert,
    why,
    "Cadence by XOLACEINC LTD",
  ]
    .filter(Boolean)
    .join("\n\n");

  const parts = [
    `<h1 class="title" style="margin:0;${FONT};font-size:32px;line-height:38px;font-weight:700;letter-spacing:-0.6px;color:#0b0b0f">${escapeHtml(title)}</h1>`,
    `<p style="margin:12px 0 0;${FONT};font-size:16px;line-height:25px;color:#45454d">${escapeHtml(intro)}</p>`,
  ];
  if (button !== undefined) {
    parts.push(`<table class="button" role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:26px"><tr>
<td align="center" bgcolor="#3221fc" style="border-radius:999px;background:#3221fc"><a href="${escapeHtml(button.url)}" style="display:block;padding:16px 36px;${FONT};font-size:16px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none">${escapeHtml(button.label)}</a></td>
</tr></table>`);
  }
  if (facts.length > 0) {
    const line = `${FONT};font-size:15px;line-height:20px;padding:14px 0;border-bottom:1px solid #e8e8ec`;
    const rows = facts.map(
      ([name, value]) => `<tr>
<td valign="top" style="${line};color:#63636e;white-space:nowrap">${escapeHtml(name)}</td>
<td valign="top" align="right" style="${line};padding-left:16px;color:#0b0b0f;font-weight:600">${escapeHtml(value)}</td>
</tr>`
    );
    parts.push(
      `<table ${TABLE} style="margin-top:28px;border-top:1px solid #e8e8ec">${rows.join("")}</table>`
    );
  }
  const panel = (inside: string) =>
    `<table ${TABLE} style="margin-top:26px"><tr><td bgcolor="#f4f4f7" style="padding:18px 20px;border-radius:14px;background:#f4f4f7;${FONT}">${inside}</td></tr></table>`;
  if (alert !== undefined) {
    parts.push(
      panel(
        `<div style="font-size:15px;line-height:22px;font-weight:600;color:#0b0b0f">${escapeHtml(alert)}</div>`
      )
    );
  }
  if (code !== undefined) {
    const small = "font-size:14px;line-height:20px;color:#55555f";
    const note =
      codeNote === undefined
        ? ""
        : `<div style="margin-top:4px;${small}">${escapeHtml(codeNote)}</div>`;
    parts.push(
      panel(
        `<div style="${small}">${CODE_LABEL}</div><div style="margin-top:6px;font-size:25px;line-height:32px;font-weight:700;letter-spacing:2.5px;color:#0b0b0f">${escapeHtml(code)}</div>${note}`
      )
    );
  }

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(subject)}</title>
<style>
@media (max-width:620px){
.outer{padding:0!important}
.top{border-radius:0!important;padding:20px 24px 0!important}
.card{border-radius:0!important;padding:32px 24px 36px!important}
.foot{padding:24px 24px 32px!important}
.title{font-size:28px!important;line-height:34px!important}
.button{width:100%!important}
}
</style>
</head>
<body style="margin:0;padding:0;background:#f4f4f7">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(intro)}</div>
<table ${TABLE} bgcolor="#f4f4f7" style="background:#f4f4f7"><tr><td class="outer" align="center" style="padding:40px 16px">
<table ${TABLE} style="max-width:600px">
<tr><td class="top" bgcolor="#3221fc" style="border-radius:20px 20px 0 0;background:#3221fc;padding:28px 48px 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding-right:8px"><img src="${WHITE_LOGO}" width="30" height="30" alt="" style="display:block;border:0"></td>
<td style="${FONT};font-size:19px;line-height:30px;font-weight:700;letter-spacing:-0.2px;color:#ffffff">Cadence</td>
</tr></table></td></tr>
<tr><td bgcolor="#3221fc" style="background:#3221fc"><img src="${siteUrl}/email/${content.art}.png" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>
<tr><td class="card" bgcolor="#ffffff" style="border-radius:0 0 20px 20px;background:#ffffff;padding:44px 48px">
${parts.join("\n")}
</td></tr>
<tr><td class="foot" style="padding:28px 48px 36px;${FONT};font-size:13px;line-height:20px;color:#5d5d67">
<div>${escapeHtml(why)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px"><tr>
<td><img src="${BLUE_LOGO}" width="22" height="22" alt="" style="display:block;border:0"></td>
<td style="padding-left:8px;${FONT};font-size:13px;line-height:20px;color:#5d5d67">Cadence by XOLACEINC LTD</td>
</tr></table>
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
  return { subject, text, html };
}
