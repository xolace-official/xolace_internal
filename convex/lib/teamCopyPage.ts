import { longDate } from "./dates";
import { escapeHtml } from "./html";

/** One thing in the copy: plain words, with names already in place of ids. */
export type CopyRow = Record<string, string | number | string[]>;

const WORDS: Record<string, string> = {
  planned: "Planned",
  in_progress: "In progress",
  internal_testing: "Internal testing",
  shipped: "Live",
  proposed: "Idea",
  declined: "Idea, declined",
  todo: "To do",
  blocked: "Blocked",
  in_peer_review: "In code review",
  submitted: "Waiting to be checked",
  changes_requested: "Changes asked for",
  verified: "Done",
  open: "Not done yet",
  task: "Became a task",
  done: "Done",
  decided: "Decided",
  dropped: "Dropped",
};

/** Everything a team wrote, as one plain page: people, features and their tasks, talks and logs. */
export function teamCopyPage(copy: {
  name: string;
  about: string;
  madeAt: number;
  people: { name: string; does: string }[];
  features: CopyRow[];
  tasks: CopyRow[];
  talks: CopyRow[];
  talkPoints: CopyRow[];
  dailyLogs: CopyRow[];
  comments: CopyRow[];
  feedback: CopyRow[];
  feedbackReplies: CopyRow[];
  chatMessages: CopyRow[];
}): string {
  const text = (value: CopyRow[string] | undefined) => escapeHtml(String(value ?? ""));
  const word = (status: CopyRow[string] | undefined) =>
    escapeHtml(WORDS[String(status)] ?? String(status));
  const day = (ms: CopyRow[string] | undefined) => (typeof ms === "number" ? longDate(ms) : "");
  const para = (label: string, value: CopyRow[string] | undefined) =>
    value === undefined || value === "" ? "" : `<p><b>${label}</b> ${text(value)}</p>`;
  const group = (rows: CopyRow[], key: string) => {
    const groups = new Map<string, CopyRow[]>();
    for (const row of rows) {
      const list = groups.get(String(row[key]));
      if (list === undefined) groups.set(String(row[key]), [row]);
      else list.push(row);
    }
    return groups;
  };
  const section = (title: string, parts: string[]) =>
    `<h2>${title}</h2>${parts.length === 0 ? "<p>None.</p>" : parts.join("\n")}`;

  const comments = group(copy.comments, "taskId");
  const replies = group(copy.feedbackReplies, "feedbackId");
  const tasks = group(copy.tasks, "featureId");
  const points = group(copy.talkPoints, "talkId");
  const task = (row: CopyRow) => {
    const facts = [
      word(row.status),
      row.owner === "" ? "" : text(row.owner),
      `${text(row.progress)}%`,
      row.deadline === undefined ? "" : `due ${day(row.deadline)}`,
    ].filter(Boolean);
    const doneWhen = Array.isArray(row.doneWhen) ? row.doneWhen : [];
    const said = comments.get(String(row.id)) ?? [];
    return `<h4>${text(row.title)}</h4><p class="quiet">${facts.join(", ")}</p>
${para("About:", row.description)}
${doneWhen.length === 0 ? "" : `<p><b>Done when:</b></p><ul>${doneWhen.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`}
${said.map((c) => `<p><b>${text(c.who)}</b> <span class="quiet">${day(c.at)}</span><br>${text(c.body)}</p>`).join("")}`;
  };

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(copy.name)} on Cadence</title>
<style>
body{max-width:720px;margin:0 auto;padding:32px 20px 64px;background:#fff;color:#111;font:16px/1.55 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;overflow-wrap:anywhere}
h1{font-size:32px;line-height:1.2;margin:0 0 4px}h2{font-size:24px;margin:44px 0 8px;padding-top:20px;border-top:2px solid #111}
h3{font-size:19px;margin:28px 0 2px}h4{font-size:16px;margin:20px 0 0}p{margin:4px 0;white-space:pre-wrap}ul{margin:4px 0}.quiet{color:#666}
</style>
</head>
<body>
<h1>${escapeHtml(copy.name)}</h1>
<p>${escapeHtml(copy.about)}</p>
<p class="quiet">Everything the team wrote on Cadence, as it was on ${longDate(copy.madeAt)}.</p>
${section(
  "People",
  copy.people.map((p) => `<p><b>${escapeHtml(p.name)}</b> ${escapeHtml(p.does)}</p>`)
)}
${section(
  "Features and tasks",
  copy.features.map(
    (row) =>
      `<h3>${text(row.title)}</h3><p class="quiet">${word(row.status)}, due ${day(row.deadline)}</p>${para("About:", row.description)}${para("What we expect:", row.expectedResult)}${(tasks.get(String(row.id)) ?? []).map(task).join("\n")}`
  )
)}
${section(
  "Talks",
  copy.talks.map(
    (row) =>
      `<h3>${text(row.title)}</h3><p class="quiet">${text(row.date)}</p><ul>${(
        points.get(String(row.id)) ?? []
      )
        .map(
          (p) =>
            `<li>${text(p.text)} <span class="quiet">${text(p.who)}, ${word(p.status)}${p.note === "" ? "" : `: ${text(p.note)}`}</span></li>`
        )
        .join("")}</ul>`
  )
)}
${section(
  "Daily logs",
  copy.dailyLogs.map(
    (row) =>
      `<h4>${text(row.date)}, ${text(row.who)}</h4>${para("Done:", row.done)}${para("Next:", row.next)}${para("Stuck on:", row.blockers)}`
  )
)}
${section(
  "Feedback",
  copy.feedback.map(
    (row) =>
      `<h4>${text(row.who)}, ${day(row.at)}</h4><p>${text(row.text)}</p>${(
        replies.get(String(row.id)) ?? []
      )
        .map((reply) => para(`${text(reply.who)}, ${day(reply.at)}:`, reply.text))
        .join("")}`
  )
)}
${section(
  "Chats",
  [...group(copy.chatMessages, "chatId").values()].map(
    (rows) =>
      `<h3>${text(rows[0].chat)}</h3>${rows
        .map((row) => para(`${text(row.who)}, ${day(row.at)}:`, row.text))
        .join("")}`
  )
)}
</body>
</html>`;
}
