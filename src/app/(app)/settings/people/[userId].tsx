import { useMutation, useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import { mayManage, reaches } from "@convex/lib/access";

import { AccessSection } from "@/components/people/access-section";
import { Avatar } from "@/components/people/avatar";
import { personActions } from "@/components/people/person-actions";
import { ResetCodeSheet, type IssuedResetCode } from "@/components/people/reset-code-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { ListRow, RowIcon } from "@/components/ui/list-row";
import { PAGE_GUTTER } from "@/components/ui/page";
import { Sym, symbols, type SymbolSpec } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import type { SheetAction } from "@/components/ui/use-sheet-actions";
import { roleLabel } from "@/constants/labels";
import { useSignedInUser } from "@/lib/use-current-user";

/** The icon for each thing an admin can do (personActions' keys). */
const ICONS: Record<string, SymbolSpec> = {
  "reset-password": symbols.password,
  "make-admin": symbols.makeAdmin,
  "make-member": symbols.account,
  deactivate: symbols.signOut,
  reactivate: symbols.account,
};

/**
 * Someone on the team, like a contact in WhatsApp: their picture, name, title and email, then
 * their daily logs, what they can do, and what you can change, each asking first. The server checks
 * every action itself (convex/users.ts, convex/passwords.ts).
 */
export default function PersonScreen(): JSX.Element {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const c = usePageColors();
  const router = useRouter();
  const toast = useToast();
  const me = useSignedInUser();
  const users = useQuery(api.users.list);
  const settings = useQuery(api.settings.list);
  const setRole = useMutation(api.users.setRole);
  const setActive = useMutation(api.users.setActive);
  const issueResetCode = useMutation(api.passwords.issueResetCode);
  const [asking, setAsking] = useState<SheetAction | null>(null);
  // A reset code just issued: shown once the question that issued it has gone (one sheet at a time).
  const [issued, setIssued] = useState<IssuedResetCode | null>(null);
  const [showsCode, setShowsCode] = useState(false);

  if (users === undefined || settings === undefined) {
    return (
      <DetailPage>
        <PageLoading shape="detail" />
      </DetailPage>
    );
  }
  const person = users.find((u) => u._id === userId);
  if (person === undefined) {
    return (
      <DetailPage title="Person">
        <PageNotFound message="Nobody on the team matches this link." />
      </DetailPage>
    );
  }

  const isYou = person._id === me._id;
  const reviewer = settings.find((x) => x.key === "adminTaskReviewer")?.value;
  const isReviewer =
    typeof reviewer === "object" && reviewer !== null && reviewer.userId === person._id;
  const isHead = me.team?.headId === person._id;
  const seesLogs = isYou || reaches(me.can, "logs", "see");
  const canChange =
    !isYou &&
    !isHead &&
    person.isActive &&
    reaches(me.can, "people", "manage") &&
    mayManage(me.can, person.can);
  const actions = personActions({
    person,
    myId: me._id,
    activeAdmins: users.filter((u) => u.isActive && u.role === "admin").length,
    isReviewer,
    isHead,
    mine: me.can,
    setRole: async (role) => {
      await setRole({ userId: person._id, role });
      toast(`${person.name} is now ${role === "admin" ? "an admin" : "a member"}`);
    },
    setActive: async (isActive) => {
      await setActive({ userId: person._id, isActive });
      toast(`${person.name} ${isActive ? "reactivated" : "deactivated and signed out"}`);
    },
    resetPassword: async () => {
      const { code } = await issueResetCode({ userId: person._id });
      setIssued({ name: person.name, email: person.email, code });
    },
  });

  const line = { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: c.muted } as const;
  const rowTitle = { flex: 1, fontFamily: fonts.medium, fontSize: 17 } as const;
  const chevron = <Sym symbol={symbols.forward} size={14} color={c.muted} weight="semibold" />;

  return (
    <DetailPage
      title={person.name}
      hero={
        <View style={{ alignItems: "center", paddingBottom: 22 }}>
          <Avatar size={104} name={person.name} dim={!person.isActive} />
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.4}
            style={{
              marginTop: 14,
              textAlign: "center",
              fontFamily: fonts.bold,
              fontSize: 26,
              lineHeight: 32,
              letterSpacing: -0.6,
              color: c.text,
            }}
          >
            {person.name}
          </Text>
          <Text style={{ ...line, marginTop: 4 }}>
            {[person.title, roleLabel(person, me.team)].filter(Boolean).join(", ")}
            {isYou ? " (you)" : ""}
          </Text>
          {person.about !== "" ? (
            <Text style={{ ...line, marginTop: 8, textAlign: "center", color: c.text }}>
              {person.about}
            </Text>
          ) : null}
          <Text selectable style={line}>
            {person.email}
          </Text>
          {isReviewer ? <Text style={line}>Checks the tasks admins own</Text> : null}
          {!person.isActive ? (
            <Text style={{ ...line, color: c.danger }}>Deactivated and signed out</Text>
          ) : null}
        </View>
      }
    >
      <View
        style={{
          height: 8,
          marginHorizontal: -PAGE_GUTTER,
          marginBottom: 6,
          backgroundColor: c.panel,
        }}
      />
      {seesLogs ? (
        <ListRow
          leading={<RowIcon symbol={symbols.tabLogs} />}
          leadingWidth={28}
          accessibilityLabel="Daily logs"
          accessibilityHint="What they did each day, and missed weekdays"
          isFirst
          minHeight={60}
          onPress={() =>
            router.push({ pathname: "/logs/[userId]", params: { userId: person._id } })
          }
        >
          <Text style={{ ...rowTitle, color: c.text }}>Daily logs</Text>
          {chevron}
        </ListRow>
      ) : null}
      {actions.map((action, i) => {
        const color = action.destructive === true ? c.danger : c.text;
        return (
          <ListRow
            key={action.key}
            leading={<Sym symbol={ICONS[action.key] ?? symbols.account} size={24} color={color} />}
            leadingWidth={28}
            accessibilityLabel={action.label}
            accessibilityHint={action.description}
            isFirst={i === 0 && !seesLogs}
            minHeight={60}
            onPress={() => {
              setShowsCode(false);
              setAsking(action);
            }}
          >
            <Text style={{ ...rowTitle, color }}>{action.label}</Text>
            {action.destructive === true ? null : chevron}
          </ListRow>
        );
      })}

      <View style={{ marginTop: 26 }}>
        <AccessSection person={person} isYou={isYou} isHead={isHead} canChange={canChange} />
      </View>

      {asking !== null ? (
        <ConfirmDialog
          action={asking}
          onClose={() => {
            setAsking(null);
            // iOS won't open a card in the same moment another one closes.
            setTimeout(() => setShowsCode(true), 60);
          }}
        />
      ) : issued !== null && showsCode ? (
        <ResetCodeSheet
          issued={issued}
          onClose={() => {
            setIssued(null);
            setShowsCode(false);
          }}
        />
      ) : null}
    </DetailPage>
  );
}
