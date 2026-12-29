# Cadence: features guide

What Cadence does, screen by screen, in plain language. Keep it up to date whenever a screen
changes. The original spec is [REQUIREMENTS.md](REQUIREMENTS.md); where they differ, this file
describes what's built.

Cadence is a phone app for iPhone and Android. There is no website.

## What Cadence is for

It keeps a team accountable for everything it agrees on: who owns each piece of work, how far along
it is, and whether it was really finished.

- **Your team's work is your team's.** Everything belongs to one team, and no other team can see it.
- **One owner, one deadline.** Every task has one person and one date.
- **Everyone sees everything.** Every feature, task, talk and log is visible to the whole team.
- **Done means checked.** Nothing counts as done until someone else has ticked it off.
- **Nothing gets forgotten.** What the team talked about stays on a list until it's done, decided or
  dropped.

## The words

| Word          | What it means                                                                                        |
| ------------- | ---------------------------------------------------------------------------------------------------- |
| Feature       | Something the team agreed to build, with a deadline. It's split into tasks.                          |
| Task          | One job in a feature, with one owner and one deadline (on or before the feature's).                  |
| Done when     | The short list that gets ticked off before a task is done.                                           |
| Idea          | A task anyone suggests. An admin approves it (and picks the owner and deadline) or says why not.     |
| Code review   | A code task is read by a teammate, never its owner, before it goes to be checked.                    |
| Talk, point   | A conversation the team had, and each thing that came up in it.                                      |
| Admin, member | Where someone starts. What each person can do is set part by part. Titles (CEO, CTO) change nothing. |

## How work flows

1. **An admin plans** a feature and its tasks, or approves someone's idea.
2. **The owner works on it:** In progress or Blocked (Blocked needs a note), a progress %, comments.
   Not enough time? They ask for more, and an admin decides.
3. **Code review**, for code tasks only. The reviewer approves it or asks for changes.
4. **Sent to be checked,** with a note and, if there is one, a link. An admin ticks each "Done when"
   and approves it, or asks for changes. An admin's own task is checked by the person chosen in Team
   rules, or by another admin, never by themselves.
5. **The feature moves by itself:** Planned, In progress, then Internal testing once every task is
   done. An admin marks it as live, which can't be undone.

More time counts as late when it's asked for within the hours set in Team rules (24 at first), or
when the reason isn't that the work grew. The first deadline is always kept.

## Getting in

Cadence is invite-only.

- **Welcome.** Dots swirl and spell "cadence". Two buttons: Sign in, and I have an invite.
- **Sign in,** one question at a time: your email, then your password.
- **The invite email.** Inviting someone emails them from Cadence, with a **Join Cadence** button.
  It opens the app with their email and code filled in; the code is in the email too, to type by
  hand. If the email can't be sent, the admin sees that and shares the code themselves.
- **I have an invite:** your email and the invite code (pasting the whole message works), then your
  name and a password. Then **Finish your profile**, once: a picture (needed, so the team
  knows who's who), what you do and a line about you. A code works once, for 14 days. If anything doesn't match, the answer is always
  the same, so nobody can find out who was invited.
- **A new team's head** gets a different email. Its button starts four short steps: their account (the
  email is settled, their name is filled in and can be changed), their own profile (with a picture), the team's profile
  (logo, name, what it does), and how to reach the team. Each step is saved, so they can stop and carry
  on later. Until it's finished they can't open the app or invite anyone. Then: invite your people, or
  go to the Board.
- **Forgot password?** Get a code by email (once you've confirmed your address), or ask an admin for
  one: they make it from your page in People. It works once, for 24 hours. The screen never says
  whether an email has an account. You get an email whenever your password changes.
- **Confirm your email.** Joining from the button in the invite email confirms your address. If you
  typed the code instead, Cadence emails you a button (and a code) to confirm it; until you do,
  Account says so.

## The five tabs

### Board

- **The next 7 days** on top, with who has something due. Tap a day to see that day's tasks.
- **Overdue, Waiting for a decision, My tasks,** each with its count.
- **Features,** each with its progress, deadline and up to three people. Filter by person or status,
  or find the shipped ones.
- **+** adds a task or a feature (admins), or suggests a task (members).

A **feature's page** lists its tasks, ideas waiting, people and details. A **person** on it opens
their work on that feature. A **task's page** starts with whatever needs an answer, then its owner,
deadline, status and progress, what it's done when, and its comments and history. What you can do is
at the bottom, the next step in blue.

### Tasks

- **Mine:** Late, This week, Later, Done.
- **To check:** everything waiting for your answer. Tap one to approve it or say why not. A red dot on
  the tab says something is waiting.
- **Ideas:** what the team suggested.

### Talks

Write down what the team talked about, each point for one person or for everyone. Points that aren't
done come first, under **Bring up next time**, oldest first. Tap one to make it a task, write down
what was decided, or drop it with a reason. One that became a task is ticked off when the task is done.

### Logs

Pick a day to see who wrote. On weekdays everyone writes what they did, what's next and what's in the
way, and can link tasks. A log can be changed until the day ends, then it's locked. A weekday without
one is recorded as missed. Weekends are optional.

### Profile

You, your logs and the team; then Settings, Account, Your team, Team rules and Log out. The bell opens
**Activity**, everything that changed and who did it. A red dot says there's something new.

- **Account:** your picture, name, title and a line about you: tap a line to change it. Your email
  can't be changed.
- **Settings:** Notifications (choose which ones), Theme (System, Light, Dark), Privacy and security
  (change your password, sign out your other phones), Data and storage, Help, About.
- **People:** everyone with their open tasks, and invites waiting. Admins invite, make someone an
  admin or a member, make a reset code, or deactivate someone.
- **Your team:** its logo, what it does, who leads it and how to reach it. The head taps a line to change
  it, can hand over to someone else (with their password), take a copy of everything the team wrote, and
  sees what whoever runs Cadence did to the team. A company email domain, if they add one, means only
  people with that email can join.
- **Team rules:** who checks an admin's work, when the morning summary and the log reminder go out,
  and how close to a deadline counts as late. Admins change them.

## Running Cadence

One or more people run Cadence itself (the super admin), each with an account of its own that isn't in any
team, so its email can't also be a head's or a member's. It's invited by email, from the command line.
Signing in with it opens **Teams** in place of the tabs; the picture at the top opens their settings.

Every team has one head. A super admin doesn't need a team.

- **New team:** its name, its head's name and their email. The head gets an email and does the rest.
- **The list:** teams not set up yet first, each with Email again, then the ones using Cadence and how
  many people each has.
- **A team's page:** who leads it, how to reach it, who can join. Change its name, choose a new head,
  pause it (nobody can use it until it's started again) or close it. Pausing, closing and a new head
  ask for your password. Its head is emailed when it's paused or closing.
- **Closing** stops the team at once, with 30 days to change your mind. After that, everything in it is
  erased for good, accounts too, so those people can join another team. Its head can take a copy first.
- **Its people:** everyone on the team, their details, what each can do, and all their daily logs. They can
  change someone's levels, make them an admin or a member, make a reset code, or deactivate them. The head
  is the exception: choose a new head instead.
- **What the team sees:** each change, in Activity, as done by Cadence.
- **What they can't open:** a team's Board, tasks and talks.

## Who can do what

Everyone can see the Board, tasks, talks and the team, suggest ideas, comment, update their own tasks,
review code when they're picked, and write their own log.

The rest is set for each person, in **People → someone → What they can do**. Everyone can see it; whoever
manages people taps a line to change it. Admins start with the highest level of each, members with the
lowest, except that they see everyone's logs.

| Part               | Levels, lowest first                                                                                            |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| Tasks and features | See. See and do: make them, and answer ideas. See, do and edit: change them and their dates, mark features live |
| People             | See. Invite. Manage: also change what others can do, make reset codes, switch accounts off                      |
| Everyone's logs    | Can't see (only their own). See                                                                                 |
| Finished work      | See what's waiting. Check it. Check it and answer requests for more time                                        |
| Team rules         | See. Change                                                                                                     |

- **The head** can always do everything. Nobody else on the team can demote, deactivate or reset them.
- **Nobody gives more than they have,** or changes someone who can do more than they can. That goes for
  invites too. Nobody changes their own.
- **Nobody checks their own work** or moves their own deadline. An admin's work is checked by the person
  chosen in Team rules.
- Making someone an admin or a member again starts them afresh.

The server enforces all of this, not only the screens.

## The same everywhere

- **Loading:** a page shows its grey shape until its content arrives. Pull any page down to refresh;
  changes also appear by themselves within seconds.
- **Titles** are big on the page and move into the bar as you scroll.
- **Choosing or filling in** happens in a card from the bottom. **A yes or no** ("Log out?", "Take it
  back?") is a small pop-up in the middle.
- **After a save** a short message says so. A problem is shown where it can be fixed.
- **Offline,** a bar says so, and a save says to try again instead of waiting forever.
- **Reduce Motion** and larger text sizes on the phone are respected.

## Behind the scenes

- **Notifications,** once the app is installed from a real build (they can't be tried in Expo Go):
  when you're given a task or a code review, something is ready for you to check, your work is approved
  or sent back, more time is asked for or decided, an idea is suggested or decided, or a talk gives you
  something. Never about something you did yourself.
- **The morning summary** (8:00 AM at first): what's due in the next two days, what's overdue, what's
  waiting on you, open points from talks, and yesterday's log if it's missing.
- **The log reminder** (8:00 PM at first), on weekdays when today's log isn't in.
- **Every change is recorded** with who made it and when. Deadlines, reviews and logs are never deleted,
  unless the whole team is closed.
- **Demo data** is for development only and is refused anywhere it hasn't been switched on.

## Coming next

- **To release:** the app builds (TestFlight, and the same for Android), a fresh live copy of the
  server with new invites, and a last walkthrough. The steps are in
  [HANDOVER.md](HANDOVER.md).
- **Later:** meetings in the app, with an AI summary and translation that turn what was said into
  points; a team health page; GitHub links on code tasks.
