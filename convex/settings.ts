import { v } from "convex/values";

import { mutation, query } from "./_generated/server";
import { can, requireAccess, requireUser } from "./lib/auth";
import { appError } from "./lib/errors";
import {
  getSettingDoc,
  hidePendingEmail,
  sameSettingValue,
  SETTING_KEYS,
  SETTINGS,
  validateSettingValue,
  writeSetting,
} from "./lib/settings";
import { settingKeyValidator, settingValueValidator } from "./lib/validators";
import { inTeam } from "./lib/teams";

/** Every team setting with its current value (or default), label and description. */
export const list = query({
  args: {},
  returns: v.array(
    v.object({
      key: settingKeyValidator,
      label: v.string(),
      description: v.string(),
      value: settingValueValidator,
      isDefault: v.boolean(),
      updatedAt: v.optional(v.number()),
    })
  ),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const seesEmails = can(user, "rules", "edit") || can(user, "people", "invite");
    const rows = [];
    for (const key of SETTING_KEYS) {
      const doc = await getSettingDoc(ctx, user.teamId, key);
      const value = doc === null ? SETTINGS[key].defaultValue : doc.value;
      rows.push({
        key,
        label: SETTINGS[key].label,
        description: SETTINGS[key].description,
        value: seesEmails ? value : hidePendingEmail(value),
        isDefault: doc === null,
        updatedAt: doc?.updatedAt,
      });
    }
    return rows;
  },
});

/**
 * Rules, edit: change a setting. User-valued settings need a `userId` of an active user;
 * the stored email is taken from that user's record.
 */
export const set = mutation({
  args: {
    key: settingKeyValidator,
    value: settingValueValidator,
  },
  returns: v.null(),
  handler: async (ctx, { key, value }) => {
    const admin = await requireAccess(ctx, "rules", "edit");
    if (key === "timeZone") {
      // Shown read-only in Team rules: dates in Cadence are counted in GMT, and every new
      // account takes this zone, so it isn't changed from the app.
      throw appError("INVALID_ARGUMENT", "The team time zone is fixed: dates in Cadence are GMT.");
    }
    // Being chosen lets someone check admins' work: only whoever can do that themselves gives it.
    if (key === "adminTaskReviewer" && !can(admin, "checks", "time")) {
      throw appError(
        "FORBIDDEN",
        "Only someone who can check work themselves can choose who does."
      );
    }
    validateSettingValue(key, value);

    let normalized = value;
    if (SETTINGS[key].kind === "userRef" && value !== null && typeof value === "object") {
      if (value.userId === undefined) {
        throw appError("INVALID_ARGUMENT", "Choose a user for this setting.");
      }
      const user = inTeam(await ctx.db.get("users", value.userId), admin.teamId);
      if (user === null || !user.isActive) {
        throw appError("INVALID_ARGUMENT", "Choose an active user for this setting.");
      }
      normalized = { email: user.email, userId: user._id };
    }

    // Saving what's already there changes nothing, so it isn't written or logged.
    const current = await getSettingDoc(ctx, admin.teamId, key);
    if (current !== null && sameSettingValue(current.value, normalized)) return null;

    await writeSetting(ctx, admin.teamId, key, normalized, admin._id);
    return null;
  },
});
