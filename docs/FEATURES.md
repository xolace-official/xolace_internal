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
- **Everyone sees everything.** Every feature, task, talk and log is visible to the whole team. Only
  feedback is private to the people in it.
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

1. **An admin plans** a feature and its tasks, or approves someone's idea. The same task can go to
   several people, or everyone, at once: each gets their own.
2. **The owner works on it:** In progress or Blocked (Blocked needs a note), a progress %, comments.
   Not enough time? They ask for more, and an admin decides.
3. **Code review**, for code tasks only. A task can have several reviewers, picked one by one; any one
   of them approves it or asks for changes, and that's enough.
4. **Sent to be checked,** with a note and, if there is one, a link. An admin ticks each "Done when"
   and approves it, or asks for changes. An admin's own task is checked by the person chosen in Team
   rules, or by another admin, never by themselves.
5. **The feature moves by itself:** Planned, In progress, then Internal testing once every task is
   done. An admin marks it as live, which can't be undone.

More time counts as late when it's asked for within the hours set in Team rules (24 at first), or
when the reason isn't that the work grew. The first deadline is always kept.

## Getting in

Cadence is invite-only.

- **Opening the app.** One dot bursts into many, and they gather into "cadence", like on the welcome
  page. If something is still loading they keep moving until it's ready.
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

**Giving a task to several people.** Under **Who's it for?** tick as many people as you like, or
Everyone. Each person gets their own task, with the same details and deadline but their own progress
and check, so there's still one owner for each. The button says how many it will make. It works the
same when an idea is approved. For a code task, if the reviewer is one of those people, the form asks
who reviews theirs. Afterwards each one is changed on its own.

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

Two parts: **Chats** and **Meeting notes**. The three dots at the top left switch between them.

**Chats:** the team's own chat comes first, with the team's name and logo; everyone is in it, and the head can
change its name and picture. Admins make groups with the +: a name, then faces to swipe through and tap. Only the
people in a group can read it, the team's head and admins included; someone added later sees what's written from then on.

- **A welcome from Cadence:** the first time you open the team's chat, a message comes as if just sent: hello with your
  name, what you can do in Talks and why it matters. Everyone gets their own, once, and only they see it.
- **A group has one admin:** whoever made it, marked Admin in its list. Only they add people (the +), take someone out
  (hold the person down) and change its name and picture. If they leave, someone else in it becomes the admin.
- **Leaving:** anyone can leave a group. Whoever leaves, is taken out, is deactivated or deletes their account can't
  see the group or anything in it any more. Added again, they see what's written from then on.
- **Writing:** words (web addresses open when tapped), and with the + photos (up to 10 at once), the camera, a file (up to
  25 MB), a task or a poll. A task shows how it's doing right now and opens when tapped. Leave half-way through a message
  and it's still there when you come back, until the app closes.
- **Voice notes:** hold the microphone and let go to send; slide left to throw it away. A quick tap records without
  holding. Tap the bars to jump, and the 1× to play faster.
- **Ticks,** on your own messages: a clock while it's going, one tick once it's sent, two once it's on everyone's phone,
  coloured once everyone has read it. A red mark means it didn't go; it's sent again when you're back online, or hold it
  and choose Try again.
- **Swipe a message to the right to reply to it.** Tap a quote to go to the message it's from.
- **Hold a message** to react, reply, reply in a thread (kept apart from the chat), make it a task,
  bring it up next time (which puts it in Meeting notes) or pin it to the top. On your own you also see who has read it,
  can change it for 15 minutes and delete it for everyone for an hour; whoever asked a poll can end it.
- **Who is around:** the top of a chat says who is typing and how many are online.
- **Finding things:** the search finds chats by name and messages by their words, and takes you to them. Unread shows only
  chats with something new.
- **Files open inside Cadence:** PDFs, Word, Excel, photos, videos, sounds and plain text on both phones; PowerPoint and
  the old kinds of Word and Excel (.doc, .xls) on an iPhone only for now. Anything else says it can't be shown. A file can't be saved or shared from there.
- **Kept inside the team:** a message can't be copied or shared out of Cadence, and screenshots and screen recording are off in chats. Android refuses them; on an iPhone they come
  out blank. It can't stop someone photographing the screen with another phone.

What's new is counted beside each chat, and the Talks tab has a red dot. Everyone else in the chat gets a notification
(the chat's name and "New message", never what was written or by whom),
unless they muted that chat or turned Chats off in Settings. Tap the chat's name to see who is in it and mute it. The
video and phone buttons say calls are coming soon.

**Meeting notes:** write down what the team talked about, each point for one person or for everyone. Points that aren't
done come first, under **Bring up next time**, oldest first. Tap one to make it a task, write down
what was decided, or drop it with a reason. One that became a task is ticked off when the task is done; given to
several people, it says how many are done, and is ticked off once they all are.

### Logs

Pick a day to see who wrote. On weekdays everyone writes what they did, what's next and what's in the
way, and can link tasks. A log can be changed until the day ends, then it's locked. A weekday without
one is recorded as missed. Weekends are optional.

### Profile

You, your logs and the team; then Settings, Account, My team, Feedback, Add account and Log out. The bell opens
**Activity**, everything that changed and who did it. A red dot says there's something new.

- **Account:** your picture, name, title and a line about you: tap a line to change it. Your email
  can't be changed. **Delete account** is at the bottom (below).
- **Several accounts:** Add account signs you in to another one, up to five, without signing out of this
  one. A button then floats at the bottom of Profile to switch, in one tap. If that account's sign-in has
  ended, it asks for its password first. Logging out of one goes to another that's still signed in. Only
  the account used last on the phone gets notifications.
- **Settings:** Notifications (choose which ones), Theme (System, Light, Dark), Privacy and security
  (change your password, sign out your other phones), Data and storage, Help, About.
- **People:** everyone with their open tasks, and invites waiting. Those who deleted their account
  stay at the end of the list, greyed out, and don't open. People who were deactivated are folded away
  under "No longer on the team". Admins invite, make someone an
  admin or a member, make a reset code, or deactivate someone.
- **Feedback:** a problem or a suggestion, always to someone: **Cadence** (the app itself), or
  **someone on your team**: swipe through their pictures and tap
  one or several (the head comes first). With several, you say how:
  **Together**, one conversation where they all see each other's replies, or **Each on their own**, a
  private one with each, where nobody knows who else you asked. Only the people in it can ever read
  it, not even an admin. Two parts: **For you** and **Sent**, the last one written in first. Open one to react with a tap (👍 ❤️ 🙏
  👀 ✅) or write back, as often as you like. When there's something new, the row has a red dot and says
  how many ("2 new"), and the Profile tab has a dot too. Opening it clears them.
- **My team:** its logo, what it does, who leads it and how to reach it. The round button at the
  top right opens a menu: People, and Team rules. The head taps a line to change
  it, can hand over to someone else (with their password), take a copy of everything the team wrote, and
  sees what whoever runs Cadence did to the team. A company email domain, if they add one, means only
  people with that email can join.
- **Team rules** (from My team): who checks an admin's work, when the morning summary and the log reminder go out,
  and how close to a deadline counts as late. Admins change them.

### Deleting your account

Account → Delete account, with your password. You're signed out everywhere at once and your team sees
you've left. For **14 working days** (Monday to Friday) signing in again offers **Keep my account**.
After that your name, email and picture are erased for good and the email can be invited again; your
tasks and logs stay with the team, as "Former teammate". The head has to hand over first, and the
only admin has to make someone else one.

## Running Cadence

One or more people run Cadence itself (the super admin), each with an account of its own that isn't in any
team, so its email can't also be a head's or a member's. It's invited by email, from the command line.
Signing in with it opens **Teams** in place of the tabs; the picture at the top opens their settings.

Every team has one head. A super admin doesn't need a team.

- **New team:** its name, its head's name and their email. The head gets an email and does the rest.
- **The list:** teams not set up yet first, each with Email again, then the ones using Cadence and how
  many people each has.
- **Feedback,** at the top: what people on every team say about Cadence itself. They answer as Cadence,
  without their name. There's no notification; the row says how many are new.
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

## New versions

A version is three numbers, like 1.4.2. The first goes up when Cadence changes completely, the middle one when
something new is added, the last for a fix or a small change.

When there's a newer version, a card says so as Cadence opens: what's new, **Update now** and **Later**. Most
updates download in the card and Cadence opens again by itself; one that needs a new install opens the page to get
it. **Later** puts it off until Cadence is next opened.

Whoever runs Cadence can make it a must (Settings → App versions → Everyone must update). Then the card can't be
closed until the update is in. The same switch turns it off again.

## The same everywhere

- **A new day:** the first time you open Cadence each day it starts afresh, on the Board with everything
  loaded again, not where you left it. A link or a notification still opens its own page, and a form
  with something typed in it is never thrown away.
- **An empty page** shows a picture, a few words, and what to do about it.
- **Picking a date** opens a calendar as wide as the screen, the same on every phone.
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
