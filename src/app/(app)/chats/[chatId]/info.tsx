import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState, type JSX } from "react";
import { Pressable, Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { CHAT_LIMITS } from "@convex/lib/constants";

import { plural } from "@/components/board/board-stats";
import { firstName } from "@/components/board/task-lines";
import { ChatPicture } from "@/components/chat/chat-picture";
import { useChat, useChatActions, useChatPeople, type ChatRow } from "@/components/chat/chats";
import { pickPhoto } from "@/components/chat/pick-photo";
import { listNames } from "@/components/feedback/someone";
import { useIsOffline } from "@/components/offline-banner";
import { FacePicker } from "@/components/people/face-picker";
import { Field } from "@/components/planning/field";
import { PictureSheet } from "@/components/settings/picture-sheet";
import { SettingNote, SettingRow, SwitchRow } from "@/components/settings/setting-row";
import type { PhotoChoice } from "@/components/settings/use-change-photo";
import { CameraBadge } from "@/components/settings/your-picture";
import { ActionSheet } from "@/components/ui/action-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { LineList } from "@/components/ui/line-list";
import { RoundButton } from "@/components/ui/round-button";
import { SaveSheet } from "@/components/ui/save-sheet";
import { Section } from "@/components/ui/section";
import { SheetScrollView } from "@/components/ui/sheet";
import { symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { tick } from "@/lib/haptics";
import { useSignedInUser } from "@/lib/use-current-user";

type TeamMate = FunctionReturnType<typeof api.users.list>[number];

/**
 * A chat's own page: its picture and name, calls, muting it, and who is in it. A group's
 * one admin adds people with the +, and holds someone down to take them out.
 */
export default function ChatInfoScreen(): JSX.Element {
  const { chatId } = useLocalSearchParams<{ chatId: string }>();
  const chat = useChat(chatId);
  const people = useChatPeople(chat);
  const team = useQuery(api.users.list);
  const me = useSignedInUser();
  const { setMuted, setPicture, removePerson, leave } = useChatActions();
  /** Someone in the group, held down: their choices are open. */
  const [tapped, setTapped] = useState<TeamMate | null>(null);
  const goesToPage = useRef(false);
  const isOffline = useIsOffline();
  const router = useRouter();
  const toast = useToast();
  const c = usePageColors();
  const [card, setCard] = useState<"name" | "picture" | "add" | "leave" | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const picked = useRef<PhotoChoice | null>(null);

  if (chat === undefined) {
    return (
      <DetailPage title="">
        <PageLoading />
      </DetailPage>
    );
  }
  if (chat === null) {
    return (
      <DetailPage title="">
        <PageNotFound message="This chat isn't there any more." />
      </DetailPage>
    );
  }

  // Everyone is in the team's own chat already. In a group, whoever isn't yet can be added.
  const notIn = chat.isTeam
    ? []
    : (team ?? []).filter((user) => user.isActive && !chat.people?.includes(user._id));

  const { withId } = chat;
  const other = withId === null ? undefined : team?.find((user) => user._id === withId);
  const canTakeOut = chat.canEdit && !chat.isTeam;
  const openPage = (userId: Id<"users">) =>
    router.push({ pathname: "/settings/people/[userId]", params: { userId } });

  const closePicture = () => {
    const choice = picked.current;
    picked.current = null;
    setCard(null);
    if (choice === null) return;
    // The camera and photos are screens of the phone's own: let the card leave first.
    setTimeout(() => void changePicture(choice), 60);
  };

  async function changePicture(choice: PhotoChoice) {
    if (chat === null || chat === undefined) return;
    if (isOffline) {
      toast(OFFLINE_SAVE_MESSAGE, "problem");
      return;
    }
    try {
      const photo =
        choice === "remove"
          ? null
          : await pickPhoto(choice, {
              isSquare: true,
              onRefused: (why) => toast(why, "problem"),
            });
      if (photo === null && choice !== "remove") return;
      setIsSaving(true);
      await setPicture(chat.id, photo);
      toast(photo === null ? "Picture removed" : "Picture changed");
    } catch (e) {
      toast(getErrorMessage(e, "That didn't work. Try again."), "problem");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <DetailPage
      title={chat.name}
      action={
        chat.canEdit && notIn.length > 0 ? (
          <RoundButton symbol={symbols.add} label="Add people" onPress={() => setCard("add")} />
        ) : undefined
      }
      hero={
        <View style={{ alignItems: "center", gap: 12, paddingBottom: 20 }}>
          {chat.canEdit ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change the chat's picture"
              accessibilityState={{ busy: isSaving }}
              disabled={isSaving}
              onPress={() => setCard("picture")}
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
              <ChatPicture chat={chat} size={104} />
              <CameraBadge isBusy={isSaving} />
            </Pressable>
          ) : (
            <ChatPicture chat={chat} size={104} />
          )}
          <View style={{ alignItems: "center", gap: 2 }}>
            <Text
              accessibilityRole="header"
              style={{
                textAlign: "center",
                fontFamily: fonts.extraBold,
                fontSize: 26,
                letterSpacing: -0.6,
                color: c.text,
              }}
            >
              {chat.name}
            </Text>
            <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.muted }}>
              {[
                chat.withId !== null
                  ? (other?.title ?? "")
                  : chat.isTeam
                    ? "Everyone on the team"
                    : "Group",
                people === undefined || chat.withId !== null
                  ? ""
                  : plural(people.length, "person", "people"),
              ]
                .filter(Boolean)
                .join(", ")}
            </Text>
          </View>
        </View>
      }
    >
      <View style={{ gap: 26 }}>
        <View>
          <SettingRow
            symbol={symbols.video}
            title="Video call"
            isFirst
            onPress={() => toast("Video calls are coming soon")}
          />
          <SettingRow
            symbol={symbols.call}
            title="Voice call"
            onPress={() => toast("Voice calls are coming soon")}
          />
          <SwitchRow
            symbol={symbols.bellOff}
            title="Mute"
            detail="No notifications from this chat"
            isOn={chat.isMuted}
            onChange={(isMuted) => {
              if (isOffline) toast(OFFLINE_SAVE_MESSAGE, "problem");
              else {
                setMuted({ chatId: chat.id, isMuted }).catch((e: unknown) =>
                  toast(getErrorMessage(e), "problem")
                );
              }
            }}
          />
          {withId === null ? null : (
            <SettingRow
              symbol={symbols.tabProfile}
              title="Their page"
              detail="Their work and how to reach them"
              onPress={() => openPage(withId)}
            />
          )}
          {chat.canEdit ? (
            <SettingRow
              symbol={symbols.write}
              title="Name"
              detail={chat.name}
              onPress={() => setCard("name")}
            />
          ) : null}
        </View>
        {withId !== null ? (
          <SettingNote>
            Only the two of you can read this chat. The team&apos;s head and admins can&apos;t.
          </SettingNote>
        ) : chat.isTeam ? (
          <SettingNote>
            It starts with the team&apos;s name and logo, and its head can change both here. Whoever
            joins the team joins this chat too.
          </SettingNote>
        ) : (
          <SettingNote>
            {`Only the people in this group can read it. Whoever is added sees what's written from then on.${
              canTakeOut && (chat.people?.length ?? 0) > 1
                ? " You're its admin: hold someone down to take them out."
                : ""
            }`}
          </SettingNote>
        )}
        <SettingNote>
          Screenshots and screen recording are off in chats, so what&apos;s written stays in the
          team.
        </SettingNote>
        {withId !== null ? null : (
          <Section title="People" aside={people === undefined ? undefined : String(people.length)}>
            <LineList
              lines={(people ?? []).map((person) => ({
                key: person._id,
                name: person.name,
                title: person._id === me._id ? "You" : person.name,
                detail:
                  person._id === me.team?.headId ? "Head" : person.title === "" ? "" : person.title,
                aside: !chat.isTeam && person._id === chat.adminId ? "Admin" : undefined,
                onPress: () => openPage(person._id),
                onLongPress:
                  canTakeOut && person._id !== me._id
                    ? () => {
                        tick();
                        setTapped(person);
                      }
                    : undefined,
              }))}
              shown={8}
              empty=""
            />
          </Section>
        )}
        {chat.isTeam || withId !== null ? null : (
          <SettingRow
            symbol={symbols.signOut}
            title="Leave group"
            isFirst
            isDanger
            onPress={() => setCard("leave")}
          />
        )}
      </View>
      {card === "leave" ? (
        <ConfirmDialog
          action={{
            key: "leave",
            label: "Leave",
            destructive: true,
            confirm: {
              title: `Leave ${chat.name}?`,
              message: `You won't see it or anything in it any more. What you wrote stays.${
                chat.canEdit && (chat.people?.length ?? 0) > 1
                  ? " Someone else in it becomes its admin."
                  : ""
              }`,
              label: "Leave",
            },
            run: async () => {
              await leave({ chatId: chat.id });
              toast(`You left ${chat.name}`);
              // This page has nothing to show by now, so it can't wait for the card to close.
              setTimeout(() => router.dismissTo("/talks"), 60);
            },
          }}
          onClose={() => setCard(null)}
        />
      ) : null}
      {tapped === null ? null : (
        <ActionSheet
          title={tapped.name}
          subtitle={tapped.title}
          actions={[
            {
              key: "page",
              label: "See their page",
              symbol: symbols.tabProfile,
              local: true,
              run: async () => {
                goesToPage.current = true;
              },
            },
            {
              key: "out",
              label: "Take out of the group",
              symbol: symbols.signOut,
              destructive: true,
              confirm: {
                title: `Take ${firstName(tapped.name)} out?`,
                message: "They won't see this group or anything in it any more.",
                label: "Take out",
              },
              run: async () => {
                await removePerson({ chatId: chat.id, userId: tapped._id });
                toast(`${firstName(tapped.name)} is out of the group`);
              },
            },
          ]}
          onClose={() => {
            setTapped(null);
            // Once the card has gone.
            if (goesToPage.current) setTimeout(() => openPage(tapped._id), 60);
            goesToPage.current = false;
          }}
        />
      )}
      {card === "name" ? <NameSheet chat={chat} onClose={() => setCard(null)} /> : null}
      {card === "add" ? (
        <AddSheet chat={chat} people={notIn} onClose={() => setCard(null)} />
      ) : null}
      {card === "picture" ? (
        <PictureSheet
          title="The chat's picture"
          hasPicture={chat.picture !== null && !(chat.isTeam && chat.picture === me.team?.logo)}
          onChoose={(choice) => {
            picked.current = choice;
          }}
          onClose={closePicture}
        />
      ) : null}
    </DetailPage>
  );
}

function AddSheet({
  chat,
  people,
  onClose,
}: {
  chat: ChatRow;
  /** Whoever isn't in it yet. */
  people: readonly TeamMate[];
  onClose: () => void;
}): JSX.Element {
  const c = usePageColors();
  const me = useSignedInUser();
  const { addPeople } = useChatActions();
  const toast = useToast();
  const [picked, setPicked] = useState<readonly Id<"users">[]>([]);
  const names = listNames(
    people.filter((person) => picked.includes(person._id)).map((person) => firstName(person.name))
  );
  return (
    <SaveSheet
      title="Add people"
      saveLabel="Add"
      isChanged={picked.length > 0}
      onSave={async () => {
        await addPeople({ chatId: chat.id, people: [...picked] });
        toast(`${names} added`);
      }}
      onClose={onClose}
    >
      <SheetScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 14, gap: 14 }}
      >
        <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: c.muted }}>
          {picked.length === 0 ? `Who joins ${chat.name}?` : names}
        </Text>
        <FacePicker
          inset={20}
          people={people}
          headId={me.team?.headId ?? undefined}
          selected={picked}
          onToggle={(id) =>
            setPicked((all) =>
              all.includes(id) ? all.filter((other) => other !== id) : [...all, id]
            )
          }
        />
      </SheetScrollView>
    </SaveSheet>
  );
}

function NameSheet({ chat, onClose }: { chat: ChatRow; onClose: () => void }): JSX.Element {
  const { rename } = useChatActions();
  const toast = useToast();
  const [name, setName] = useState(chat.name);
  return (
    <SaveSheet
      title="Chat name"
      isChanged={name.trim() !== chat.name}
      problem={name.trim() === "" ? "Give it a name." : null}
      onSave={async () => {
        await rename({ chatId: chat.id, name });
        toast("Name changed");
      }}
      onClose={onClose}
    >
      <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 14 }}>
        <Field
          label="Everyone in the chat sees this"
          accessibilityLabel="Chat name"
          value={name}
          onChangeText={setName}
          maxLength={CHAT_LIMITS.name}
          autoFocus
        />
      </SheetScrollView>
    </SaveSheet>
  );
}
