/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as account from "../account.js";
import type * as accountDelete from "../accountDelete.js";
import type * as activity from "../activity.js";
import type * as auth from "../auth.js";
import type * as chats from "../chats.js";
import type * as comments from "../comments.js";
import type * as crons from "../crons.js";
import type * as dailyLogs from "../dailyLogs.js";
import type * as demo from "../demo.js";
import type * as digest from "../digest.js";
import type * as emails from "../emails.js";
import type * as extensions from "../extensions.js";
import type * as features from "../features.js";
import type * as feedback from "../feedback.js";
import type * as http from "../http.js";
import type * as invites from "../invites.js";
import type * as lib_access from "../lib/access.js";
import type * as lib_accountDelete from "../lib/accountDelete.js";
import type * as lib_accounts from "../lib/accounts.js";
import type * as lib_activity from "../lib/activity.js";
import type * as lib_activityKinds from "../lib/activityKinds.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_chats from "../lib/chats.js";
import type * as lib_checkPassword from "../lib/checkPassword.js";
import type * as lib_constants from "../lib/constants.js";
import type * as lib_dates from "../lib/dates.js";
import type * as lib_email from "../lib/email.js";
import type * as lib_emailArt from "../lib/emailArt.js";
import type * as lib_emailTemplates from "../lib/emailTemplates.js";
import type * as lib_errors from "../lib/errors.js";
import type * as lib_extensions from "../lib/extensions.js";
import type * as lib_feedback from "../lib/feedback.js";
import type * as lib_files from "../lib/files.js";
import type * as lib_heads from "../lib/heads.js";
import type * as lib_html from "../lib/html.js";
import type * as lib_inviteCodes from "../lib/inviteCodes.js";
import type * as lib_lateRule from "../lib/lateRule.js";
import type * as lib_oneTimeCodes from "../lib/oneTimeCodes.js";
import type * as lib_openAppPage from "../lib/openAppPage.js";
import type * as lib_profile from "../lib/profile.js";
import type * as lib_push from "../lib/push.js";
import type * as lib_reviewers from "../lib/reviewers.js";
import type * as lib_reviews from "../lib/reviews.js";
import type * as lib_settings from "../lib/settings.js";
import type * as lib_stream from "../lib/stream.js";
import type * as lib_talks from "../lib/talks.js";
import type * as lib_tasks from "../lib/tasks.js";
import type * as lib_teamCopyPage from "../lib/teamCopyPage.js";
import type * as lib_teams from "../lib/teams.js";
import type * as lib_validators from "../lib/validators.js";
import type * as lib_versions from "../lib/versions.js";
import type * as lib_views from "../lib/views.js";
import type * as myTeam from "../myTeam.js";
import type * as overdue from "../overdue.js";
import type * as passwords from "../passwords.js";
import type * as push from "../push.js";
import type * as releases from "../releases.js";
import type * as reviews from "../reviews.js";
import type * as seed from "../seed.js";
import type * as settings from "../settings.js";
import type * as strayFiles from "../strayFiles.js";
import type * as stream from "../stream.js";
import type * as streamZip from "../streamZip.js";
import type * as talks from "../talks.js";
import type * as tasks from "../tasks.js";
import type * as teamCopy from "../teamCopy.js";
import type * as teamErase from "../teamErase.js";
import type * as teams from "../teams.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  account: typeof account;
  accountDelete: typeof accountDelete;
  activity: typeof activity;
  auth: typeof auth;
  chats: typeof chats;
  comments: typeof comments;
  crons: typeof crons;
  dailyLogs: typeof dailyLogs;
  demo: typeof demo;
  digest: typeof digest;
  emails: typeof emails;
  extensions: typeof extensions;
  features: typeof features;
  feedback: typeof feedback;
  http: typeof http;
  invites: typeof invites;
  "lib/access": typeof lib_access;
  "lib/accountDelete": typeof lib_accountDelete;
  "lib/accounts": typeof lib_accounts;
  "lib/activity": typeof lib_activity;
  "lib/activityKinds": typeof lib_activityKinds;
  "lib/auth": typeof lib_auth;
  "lib/chats": typeof lib_chats;
  "lib/checkPassword": typeof lib_checkPassword;
  "lib/constants": typeof lib_constants;
  "lib/dates": typeof lib_dates;
  "lib/email": typeof lib_email;
  "lib/emailArt": typeof lib_emailArt;
  "lib/emailTemplates": typeof lib_emailTemplates;
  "lib/errors": typeof lib_errors;
  "lib/extensions": typeof lib_extensions;
  "lib/feedback": typeof lib_feedback;
  "lib/files": typeof lib_files;
  "lib/heads": typeof lib_heads;
  "lib/html": typeof lib_html;
  "lib/inviteCodes": typeof lib_inviteCodes;
  "lib/lateRule": typeof lib_lateRule;
  "lib/oneTimeCodes": typeof lib_oneTimeCodes;
  "lib/openAppPage": typeof lib_openAppPage;
  "lib/profile": typeof lib_profile;
  "lib/push": typeof lib_push;
  "lib/reviewers": typeof lib_reviewers;
  "lib/reviews": typeof lib_reviews;
  "lib/settings": typeof lib_settings;
  "lib/stream": typeof lib_stream;
  "lib/talks": typeof lib_talks;
  "lib/tasks": typeof lib_tasks;
  "lib/teamCopyPage": typeof lib_teamCopyPage;
  "lib/teams": typeof lib_teams;
  "lib/validators": typeof lib_validators;
  "lib/versions": typeof lib_versions;
  "lib/views": typeof lib_views;
  myTeam: typeof myTeam;
  overdue: typeof overdue;
  passwords: typeof passwords;
  push: typeof push;
  releases: typeof releases;
  reviews: typeof reviews;
  seed: typeof seed;
  settings: typeof settings;
  strayFiles: typeof strayFiles;
  stream: typeof stream;
  streamZip: typeof streamZip;
  talks: typeof talks;
  tasks: typeof tasks;
  teamCopy: typeof teamCopy;
  teamErase: typeof teamErase;
  teams: typeof teams;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
