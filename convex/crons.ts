import { cronJobs } from "convex/server";

import { internal } from "./_generated/api";

const crons = cronJobs();

// Deadlines end at midnight GMT, so the 00:05 run flags each day's; the other runs are a
// safety net (e.g. after a deploy). Cron times are UTC, which is GMT.
crons.cron("flag overdue tasks", "5 * * * *", internal.overdue.flag, {});

// A weekday ends at midnight GMT; the 00:10 run records it as missed for everyone who didn't log
// it, and the hourly runs after it catch up if a run was missed (never recording a day twice;
// days someone was deactivated are judged from the activity log, not the clock).
crons.cron("record missed daily logs", "10 * * * *", internal.teams.runForEach, {
  job: "recordMissed",
});

// Team times are whole hours (Team rules), so a minute past each hour this sends the morning
// digest when it's the digest's hour and, on weekdays, the log reminder when it's the reminder's
// (convex/digest.ts). Not at :00, the busiest minute on the clock.
crons.cron("morning digest and log reminder", "1 * * * *", internal.teams.runForEach, {
  job: "digest",
});

// A team closed 30 days ago goes for good (convex/teamErase.ts).
crons.cron("erase closed teams", "20 * * * *", internal.teamErase.closeDue, {});

// Someone who deleted their account, once their working days to change their mind are up.
crons.cron("erase deleted accounts", "25 * * * *", internal.accountDelete.eraseDue, {});

// Uploads nothing ever used (convex/strayFiles.ts).
crons.cron("clear stray files", "35 3 * * *", internal.strayFiles.clear, {});

export default crons;
