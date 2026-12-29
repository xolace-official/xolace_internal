import { useMutation, useQuery } from "convex/react";
import { useEffect, useState, type JSX } from "react";
import { ActivityIndicator, Share, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { ACCESS_OF_ROLE, isWithin } from "@convex/lib/access";
import { formatDeadline } from "@convex/lib/dates";
import { formatInviteCode } from "@convex/lib/inviteCodes";
import type { Role } from "@convex/lib/validators";

import { useIsOffline } from "@/components/offline-banner";
import { Field, FieldFrame } from "@/components/planning/field";
import { FormError } from "@/components/planning/form-error";
import { PillButton } from "@/components/ui/pill-button";
import { SelectList, type SelectOption } from "@/components/ui/select-list";
import { Sheet, SheetScrollView, useSheet } from "@/components/ui/sheet";
import { SheetHeader } from "@/components/ui/sheet-header";
import { fonts, usePageColors } from "@/components/ui/theme";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { useSignedInUser } from "@/lib/use-current-user";
import { useKeyboardShown } from "@/lib/use-keyboard-shown";
import { useNow } from "@/lib/use-now";

import { hasLiveCode, inviteMessage } from "./invite-actions";

const ROLES: SelectOption<Role>[] = [
  {
    value: "member",
    label: "Member",
    description: "Works on tasks and suggests new ones. You can give them more later",
  },
  { value: "admin", label: "Admin", description: "Can do everything, except lead the team" },
];

/**
 * Invite someone (whoever can), in a small card over the People list: their email, title and role.
 * Create makes the invite and its one-time code; the same card then says whether it was emailed, and shows the code with Share
 * (the phone's share sheet, which has Copy) and Done. The server re-checks everything (a valid
 * email, no account or pending invite for it already).
 */
export function InviteSheet({ onClose }: { onClose: () => void }): JSX.Element {
  const [createdId, setCreatedId] = useState<Id<"invites"> | null>(null);
  return (
    <Sheet onClose={onClose}>
      {createdId === null ? (
        <InviteFields onCreated={setCreatedId} />
      ) : (
        <InviteReady inviteId={createdId} />
      )}
    </Sheet>
  );
}

function InviteFields({ onCreated }: { onCreated: (id: Id<"invites">) => void }): JSX.Element {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardShown();
  const { setLocked } = useSheet();
  const create = useMutation(api.invites.create);
  const isOffline = useIsOffline();
  // Nobody gives more than they have.
  const canInviteAdmin = isWithin(ACCESS_OF_ROLE.admin, useSignedInUser().can);
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // No swiping it away while it's saving (offline it can always close).
  useEffect(() => {
    setLocked(busy && !isOffline);
    return () => setLocked(false);
  }, [busy, isOffline, setLocked]);

  async function submit() {
    if (!email.includes("@") || title.trim() === "") {
      setError("Add their email address and their title.");
      return;
    }
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      onCreated(await create({ email, title, role }));
    } catch (e) {
      setError(getErrorMessage(e));
      setBusy(false);
    }
  }

  return (
    <View style={{ flexShrink: 1, paddingBottom: (keyboard ? 0 : insets.bottom) + 12 }}>
      <SheetHeader
        title="Invite someone"
        note="They get a one-time code to join with."
        isBusy={busy && !isOffline}
      />
      <SheetScrollView
        contentContainerStyle={{ gap: 20, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 8 }}
      >
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="name@company.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          textContentType="none"
        />
        <Field label="Title" value={title} onChangeText={setTitle} placeholder="e.g. COO" />
        <FieldFrame label="Role" hasLine={false}>
          <SelectList
            label="Role"
            options={canInviteAdmin ? ROLES : ROLES.slice(0, 1)}
            selected={[role]}
            onPick={setRole}
          />
        </FieldFrame>
      </SheetScrollView>
      <View style={{ gap: 12, paddingHorizontal: 20, paddingTop: 8 }}>
        <FormError message={error} />
        <PillButton label="Create invite" isLoading={busy} onPress={() => void submit()} />
      </View>
    </View>
  );
}

function InviteReady({ inviteId }: { inviteId: Id<"invites"> }): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const { close } = useSheet();
  const now = useNow();
  // The new invite, with its code, from the admin's list.
  const invite = useQuery(api.invites.list, {})?.find((i) => i._id === inviteId);
  const code =
    invite !== undefined && hasLiveCode(invite, now) ? (invite.code ?? undefined) : undefined;
  // Emailed: there's nothing left to do, so Done is the main button.
  const wasEmailed = invite?.emailStatus === "sending" || invite?.emailStatus === "sent";
  const until =
    invite?.expiresAt === undefined ? "" : `, until ${formatDeadline(invite.expiresAt, now)}`;
  return (
    <View style={{ paddingBottom: insets.bottom + 12 }}>
      <SheetHeader
        title="Invite ready"
        note={
          invite === undefined
            ? "Send them this code."
            : invite.emailStatus === "sending"
              ? `Emailing it to ${invite.email}…`
              : invite.emailStatus === "sent"
                ? `We emailed ${invite.email} a button to join. It works once${until}.`
                : invite.emailStatus === "failed"
                  ? `The email didn't go. Send this code to ${invite.email} yourself.`
                  : `Send this code to ${invite.email}. It works once${until}.`
        }
      />
      <View style={{ gap: 16, paddingHorizontal: 20, paddingTop: 4 }}>
        <View
          style={{
            minHeight: 76,
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 20,
            borderRadius: 18,
            borderCurve: "continuous",
            backgroundColor: c.panelHigh,
          }}
        >
          {code === undefined ? (
            <ActivityIndicator color={c.text} />
          ) : (
            <Text
              selectable
              numberOfLines={1}
              adjustsFontSizeToFit
              accessibilityLabel={`Invite code ${code.split("").join(" ")}`}
              style={{ fontFamily: fonts.extraBold, fontSize: 30, letterSpacing: 2, color: c.text }}
            >
              {formatInviteCode(code)}
            </Text>
          )}
        </View>
        <View style={{ gap: 10 }}>
          <PillButton
            label="Share code"
            variant={wasEmailed ? "secondary" : "primary"}
            isDisabled={code === undefined}
            onPress={() => {
              if (invite === undefined) return;
              Share.share({ message: inviteMessage(invite, now) }).catch(() => {});
            }}
          />
          <PillButton label="Done" variant={wasEmailed ? "primary" : "secondary"} onPress={close} />
        </View>
      </View>
    </View>
  );
}
