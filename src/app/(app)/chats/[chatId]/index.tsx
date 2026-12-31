import { useMutation } from "convex/react";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState, type JSX } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { CHAT_LIMITS, TALK_LIMITS } from "@convex/lib/constants";
import { calendarDaysBetween, formatDeadline, toDateOnly } from "@convex/lib/dates";

import { MAX_BOARD_WIDTH } from "@/components/board/board-theme";
import { plural } from "@/components/board/board-stats";
import { AddCard, type ChatAddition } from "@/components/chat/add-card";
import { Bubble, ChatLine } from "@/components/chat/bubble";
import { ChatPicture } from "@/components/chat/chat-picture";
import {
  eventLine,
  useChat,
  useChatActions,
  useChatPeople,
  useMessages,
  useNames,
  type ChatMessage,
} from "@/components/chat/chats";
import { MessageSheet, type MessageChoice } from "@/components/chat/message-sheet";
import { PhotoView } from "@/components/chat/photo-view";
import { pickPhoto } from "@/components/chat/pick-photo";
import { TaskSheet } from "@/components/chat/task-sheet";
import { useIsOffline } from "@/components/offline-banner";
import { WritePointSheet } from "@/components/talks/write-point-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DetailPage, PageLoading, PageNotFound, useGoBack } from "@/components/ui/detail-page";
import { MessageBox } from "@/components/ui/message-box";
import { RoundButton } from "@/components/ui/round-button";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { useSignedInUser } from "@/lib/use-current-user";
import { useKeyboardShown } from "@/lib/use-keyboard-shown";
import { useNow } from "@/lib/use-now";

/** "Today", "Yesterday", then "Fri 9 Jan". */
function dayName(at: number, now: number): string {
  const days = calendarDaysBetween(at, now);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : formatDeadline(at, now);
}

/**
 * A chat, as in WhatsApp: the newest message at the bottom, over the box you write in. The one page
 * with a frame of its own rather than `Page`, since it starts at its end and has no big title. Its
 * name opens who is in it.
 */
export default function ChatScreen(): JSX.Element {
  const { chatId } = useLocalSearchParams<{ chatId: string }>();
  const chat = useChat(chatId);
  const people = useChatPeople(chat);
  const me = useSignedInUser();
  const { messages, isAll, loadOlder } = useMessages(chatId);
  const nameOf = useNames();
  const { send, react, markSeen, remove } = useChatActions();
  const createTalk = useMutation(api.talks.create);
  const router = useRouter();
  const goBack = useGoBack();
  const toast = useToast();
  const now = useNow();
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const keyboardShown = useKeyboardShown();
  // The message whose card is open, the one being answered, and the words going to Meeting notes.
  const [open, setOpen] = useState<ChatMessage | null>(null);
  const [isSendingPhoto, setIsSendingPhoto] = useState(false);
  const isOffline = useIsOffline();
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [point, setPoint] = useState<string | null>(null);
  const chosen = useRef<MessageChoice | null>(null);
  // What the + adds, its cards, the photo filling the screen, and the message being deleted.
  const [card, setCard] = useState<"add" | "task" | null>(null);
  const adding = useRef<ChatAddition | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Id<"chatMessages"> | null>(null);

  // Looking at it is reading it, what arrives meanwhile included.
  const isUnread = isFocused && (chat?.unread ?? 0) > 0;
  const newest = messages[0]?.id;
  useEffect(() => {
    if (isUnread) void markSeen({ chatId }).catch(() => undefined);
  }, [isUnread, newest, chatId, markSeen]);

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

  const mineOn = (message: ChatMessage) =>
    message.reactions.find((reaction) => reaction.userId === me._id)?.as;
  const params = { chatId: chat.id };

  /** Sent: nothing to answer now, unless another message was chosen meanwhile. */
  const answered = (to: ChatMessage | null) =>
    setReplyTo((now) => (now?.id === to?.id ? null : now));

  async function sendTask(taskId: Id<"tasks">) {
    if (isOffline) {
      toast(OFFLINE_SAVE_MESSAGE, "problem");
      return;
    }
    try {
      await send(chatId, { text: "", taskId, replyTo: replyTo?.id });
      answered(replyTo);
    } catch (e) {
      toast(getErrorMessage(e, "Couldn't send the task. Try again."), "problem");
    }
  }

  const closeAdd = () => {
    const what = adding.current;
    adding.current = null;
    setCard(null);
    if (what === null) return;
    // The camera, the photos and the next card wait for this one to leave.
    setTimeout(() => {
      if (what === "task") setCard("task");
      else void sendPhoto(what);
    }, 60);
  };

  async function sendPhoto(from: "library" | "camera") {
    if (chat === null || chat === undefined) return;
    if (isOffline) {
      toast(OFFLINE_SAVE_MESSAGE, "problem");
      return;
    }
    try {
      const picked = await pickPhoto(from, { onRefused: (why) => toast(why, "problem") });
      if (picked === null) return;
      setIsSendingPhoto(true);
      await send(chat.id, { text: "", photo: picked, replyTo: replyTo?.id });
      answered(replyTo);
    } catch (e) {
      toast(getErrorMessage(e, "Couldn't send the photo. Try again."), "problem");
    } finally {
      setIsSendingPhoto(false);
    }
  }

  const closeCard = () => {
    const message = open;
    const choice = chosen.current;
    chosen.current = null;
    setOpen(null);
    if (message === null || choice === null) return;
    if (choice.do === "react") {
      react(message, choice.as, mineOn(message)).catch((e: unknown) =>
        toast(getErrorMessage(e), "problem")
      );
    } else if (choice.do === "reply") setReplyTo(message);
    else if (choice.do === "delete") setTimeout(() => setToDelete(message.id), 60);
    // iOS won't open a card, or a form, in the moment another one closes.
    else if (choice.do === "point") setTimeout(() => setPoint(message.text), 60);
    else {
      const title = message.text.slice(0, TALK_LIMITS.title);
      setTimeout(() => router.push({ pathname: "/tasks/new", params: { title } }), 60);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.page }} behavior="padding">
      {isFocused ? <StatusBar style={c.statusBar} /> : null}
      <View
        style={{
          paddingTop: insets.top,
          borderBottomWidth: 1,
          borderBottomColor: c.hairline,
        }}
      >
        <View
          style={{
            height: 60,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingLeft: 8,
            paddingRight: 20,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={goBack}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.5 : 1,
            })}
          >
            <Sym symbol={symbols.back} size={22} color={c.text} weight="semibold" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Who is in it, and its settings"
            onPress={() => router.push({ pathname: "/chats/[chatId]/info", params })}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <ChatPicture chat={chat} size={40} />
            <View style={{ flex: 1 }}>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={{ fontFamily: fonts.bold, fontSize: 17, color: c.text }}
              >
                {chat.name}
              </Text>
              <Text
                maxFontSizeMultiplier={1.2}
                style={{ fontFamily: fonts.medium, fontSize: 13, color: c.muted }}
              >
                {people === undefined ? "…" : plural(people.length, "person", "people")}
              </Text>
            </View>
          </Pressable>
          <RoundButton
            symbol={symbols.video}
            label="Video call"
            onPress={() => toast("Video calls are coming soon")}
          />
          <RoundButton
            symbol={symbols.call}
            label="Voice call"
            onPress={() => toast("Voice calls are coming soon")}
          />
        </View>
      </View>

      <FlatList
        // Upside down, so it starts at the newest and stays there as more come.
        inverted
        data={messages}
        onEndReached={loadOlder}
        onEndReachedThreshold={0.5}
        // Reading further up, a new message doesn't move what you're reading.
        maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 80 }}
        keyExtractor={(message) => message.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={{
          width: "100%",
          maxWidth: MAX_BOARD_WIDTH,
          alignSelf: "center",
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}
        ListFooterComponent={
          <View style={{ paddingBottom: 8 }}>
            {!isAll ? (
              <ActivityIndicator color={c.muted} accessibilityLabel="Loading messages" />
            ) : chat.isTeam ? (
              <ChatLine>Everyone on the team is in this chat</ChatLine>
            ) : null}
          </View>
        }
        renderItem={({ item, index }) => {
          // Newest first: the one before it in time is the next in the list.
          const before = messages[index + 1];
          const after = messages[index - 1];
          const isNewDay = before === undefined || calendarDaysBetween(before.at, item.at) > 0;
          return (
            <View>
              {isNewDay ? <ChatLine>{dayName(item.at, now)}</ChatLine> : null}
              {item.event !== null ? (
                <ChatLine>{eventLine(item, nameOf)}</ChatLine>
              ) : (
                <Bubble
                  message={item}
                  name={nameOf(item.from)}
                  isMine={item.from === me._id}
                  isFirst={isNewDay || before.from !== item.from || before.event !== null}
                  isLast={
                    after?.from !== item.from ||
                    after.event !== null ||
                    calendarDaysBetween(item.at, after.at) > 0
                  }
                  answers={
                    item.answers === null
                      ? undefined
                      : { name: nameOf(item.answers.from), words: item.answers.text }
                  }
                  taskOwner={
                    item.task === null || item.task.ownerId === null
                      ? undefined
                      : nameOf(item.task.ownerId)
                  }
                  onPress={() => setOpen(item)}
                  onOpenPhoto={() => setPhoto(item.photo)}
                  onOpenTask={() => {
                    if (item.task === null) return;
                    router.push({
                      pathname: "/tasks/[taskId]",
                      params: { taskId: item.task.id },
                    });
                  }}
                />
              )}
            </View>
          );
        }}
      />

      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: c.hairline,
          paddingHorizontal: 14,
          paddingTop: 10,
          paddingBottom: keyboardShown ? 10 : insets.bottom + 10,
          gap: 8,
        }}
      >
        {replyTo === null ? null : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.text }}>
                {`Replying to ${replyTo.from === me._id ? "yourself" : nameOf(replyTo.from)}`}
              </Text>
              <Text
                numberOfLines={1}
                style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}
              >
                {replyTo.words}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Don't reply to it"
              onPress={() => setReplyTo(null)}
              style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
            >
              <Sym symbol={symbols.close} size={16} color={c.muted} />
            </Pressable>
          </View>
        )}
        <MessageBox
          label="Message"
          sendLabel="Send"
          maxLength={CHAT_LIMITS.text}
          draftKey={`${me._id}/${chat.id}`}
          leading={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add a photo or a task"
              accessibilityState={{ busy: isSendingPhoto }}
              disabled={isSendingPhoto}
              onPress={() => setCard("add")}
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.5 : 1,
              })}
            >
              {isSendingPhoto ? (
                <ActivityIndicator color={c.text} />
              ) : (
                <Sym symbol={symbols.add} size={22} color={c.text} />
              )}
            </Pressable>
          }
          onSend={async (text) => {
            await send(chat.id, { text: text.trim(), replyTo: replyTo?.id });
            answered(replyTo);
          }}
        />
      </View>

      {open === null ? null : (
        <MessageSheet
          messageId={open.id}
          isMine={open.from === me._id}
          canDelete={open.from === me._id && now - open.at < CHAT_LIMITS.deleteMinutes * 60_000}
          words={open.words}
          hasText={open.text !== ""}
          mine={mineOn(open)}
          onChoose={(choice) => {
            chosen.current = choice;
          }}
          onClose={closeCard}
        />
      )}
      {card === "add" ? (
        <AddCard
          onChoose={(what) => {
            adding.current = what;
          }}
          onClose={closeAdd}
        />
      ) : null}
      {card === "task" ? (
        <TaskSheet onPick={(id) => void sendTask(id)} onClose={() => setCard(null)} />
      ) : null}
      {photo === null ? null : <PhotoView uri={photo} onClose={() => setPhoto(null)} />}
      {toDelete === null ? null : (
        <ConfirmDialog
          action={{
            key: "delete",
            label: "Delete",
            destructive: true,
            confirm: {
              title: "Delete this message?",
              message: "It goes for everyone, and the chat says it was deleted.",
              label: "Delete",
            },
            run: async () => {
              await remove({ messageId: toDelete });
              toast("Message deleted");
            },
          }}
          onClose={() => setToDelete(null)}
        />
      )}
      {point === null ? null : (
        <WritePointSheet
          initial={{ text: point.slice(0, TALK_LIMITS.point) }}
          saveLabel="Add to Meeting notes"
          onSave={async (written) => {
            await createTalk({
              title: `${chat.name} chat`,
              date: toDateOnly(Date.now()),
              points: [written],
              again: [],
            });
            toast("Added to Meeting notes");
          }}
          onClose={() => setPoint(null)}
        />
      )}
    </KeyboardAvoidingView>
  );
}
