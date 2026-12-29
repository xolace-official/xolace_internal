import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import { formatDeadline } from "@convex/lib/dates";
import { formatInviteCode } from "@convex/lib/inviteCodes";

import { hasLiveCode, inviteActions } from "@/components/people/invite-actions";
import { InviteSheet } from "@/components/people/invite-sheet";
import { ActionSheet } from "@/components/ui/action-sheet";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { ROLE_LABELS } from "@/constants/labels";
import { useCan } from "@/lib/use-can";
import { useSignedInUser } from "@/lib/use-current-user";
import { useNow } from "@/lib/use-now";

export type TeamPerson = FunctionReturnType<typeof api.users.list>[number];
export type PendingInvite = Doc<"invites">;

const EMAIL_STATUS = {
  sending: "Emailing it to them…",
  sent: "Emailed to them.",
  failed: "The email didn't go. Send them the code yourself, or make a new one to try again.",
} as const;

type Open =
  // The invite as opened, so its sheet can play its exit after it's revoked.
  { id: Id<"invites">; invite: Doc<"invites"> } | null;

/**
 * Everything the People page knows and does: the team (active and deactivated), the invites
 * waiting (for whoever can invite), and an invite's sheet (its code, a new one, revoke). A person opens their own page. The server checks
 * every action itself (convex/invites.ts).
 */
export function usePeoplePage() {
  const me = useSignedInUser();
  const canInvite = useCan("people", "invite");
  const router = useRouter();
  const c = usePageColors();
  const now = useNow();
  const users = useQuery(api.users.list);
  // The query refuses everyone else, so they don't ask.
  const invites = useQuery(api.invites.list, canInvite ? {} : "skip");
  const renew = useMutation(api.invites.renew);
  const revoke = useMutation(api.invites.revoke);
  const toast = useToast();
  const [open, setOpen] = useState<Open>(null);
  const [inviting, setInviting] = useState(false);

  const active = (users ?? []).filter((u) => u.isActive);
  const deactivated = (users ?? []).filter((u) => !u.isActive);
  const pending = (invites ?? []).filter((i) => i.usedAt === undefined);

  const openInvite =
    open !== null ? (pending.find((i) => i._id === open.id) ?? open.invite) : undefined;

  const overlays: JSX.Element = (
    <>
      {inviting ? <InviteSheet onClose={() => setInviting(false)} /> : null}
      {openInvite !== undefined ? (
        <ActionSheet
          title={openInvite.email}
          subtitle={`Invited as ${openInvite.title}, ${ROLE_LABELS[openInvite.role]}`}
          detail={
            hasLiveCode(openInvite, now) && openInvite.code !== undefined ? (
              <View style={{ gap: 2 }}>
                <Text
                  selectable
                  accessibilityLabel={`Invite code ${openInvite.code.split("").join(" ")}`}
                  style={{ fontFamily: fonts.black, fontSize: 28, letterSpacing: 2, color: c.text }}
                >
                  {formatInviteCode(openInvite.code)}
                </Text>
                {openInvite.expiresAt !== undefined ? (
                  <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.muted }}>
                    Works until {formatDeadline(openInvite.expiresAt, now)}. They sign up with this
                    email and the code.
                  </Text>
                ) : null}
                {openInvite.emailStatus !== undefined ? (
                  <Text
                    style={{
                      fontFamily: fonts.medium,
                      fontSize: 13,
                      color: openInvite.emailStatus === "failed" ? c.danger : c.muted,
                    }}
                  >
                    {EMAIL_STATUS[openInvite.emailStatus]}
                  </Text>
                ) : null}
              </View>
            ) : (
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.muted }}>
                No working code. Make one, then send it to them.
              </Text>
            )
          }
          actions={inviteActions({
            invite: openInvite,
            now,
            canShare: process.env.EXPO_OS !== "web",
            canCopy: process.env.EXPO_OS === "web",
            renew: async () => {
              await renew({ inviteId: openInvite._id });
              toast("New code made. The old one stopped working");
            },
            revoke: async () => {
              await revoke({ inviteId: openInvite._id });
              toast("Invite revoked");
            },
          })}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );

  return {
    me,
    canInvite,
    now,
    loaded: users !== undefined && (!canInvite || invites !== undefined),
    active,
    deactivated,
    pending,
    showPerson: (userId: Id<"users">) =>
      router.push({ pathname: "/settings/people/[userId]", params: { userId } }),
    showInvite: (invite: PendingInvite) => setOpen({ id: invite._id, invite }),
    invite: () => setInviting(true),
    overlays,
  };
}
