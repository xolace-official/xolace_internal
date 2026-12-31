import { useMutation } from "convex/react";
import { useIsFocused, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef, type JSX } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { CHAT_LIMITS, TALK_LIMITS } from "@convex/lib/constants";
import { toDateOnly } from "@convex/lib/dates";
import type { Reaction } from "@convex/lib/validators";

import { MAX_BOARD_WIDTH } from "@/components/board/board-theme";
import { firstName } from "@/components/board/task-lines";
import { listNames } from "@/components/feedback/someone";
import { WritePointSheet } from "@/components/talks/write-point-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, useChatColors, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { tick } from "@/lib/haptics";
import { useNoCapture } from "@/lib/no-capture";
import { useSignedInUser } from "@/lib/use-current-user";
import { useKeyboardShown } from "@/lib/use-keyboard-shown";
import { useNow } from "@/lib/use-now";

import { AddCard, type ChatAddition } from "./add-card";
import { Bubble, ChatLine, NewLine, type BubbleActions } from "./bubble";
import { eventLine, useNames, useView, type ChatMessage, type ChatView } from "./chats";
import { dayName, isSameDay } from "./clock";
import { Composer, type Aside } from "./composer";
import { receiptOf, type ChatFeed, type ChatFile, type Outgoing } from "./feed";
import { PopIn } from "./pop-in";
import { MessageMenu, type Anchor, type MenuChoice } from "./message-menu";
import { FileView } from "./file-view";
import { PhotoView } from "./photo-view";
import { pickFile } from "./pick-file";
import { pickPhotos } from "./pick-photo";
import { PollSheet } from "./poll-sheet";
import { SwipeReply } from "./swipe-reply";
import { TaskSheet } from "./task-sheet";
import { stopVoice } from "./voice-player";
import { ChatWall } from "./wall";
import { CADENCE, withWelcome } from "./welcome";

/** Scrolled up further than this, the button back to the newest shows. */
const AWAY = 260;
const LIT_MS = 1400;
const NOT_DONE = "That didn't go through. Check your connection and try again.";

/** The first one you hadn't read when you opened the chat, for the line over it. */
function firstUnread({ messages, unread }: ChatView, me: Id<"users">) {
  if (unread === 0) return null;
  const theirs = messages.filter(({ from, event }) => from !== me && event === null);
  const first = theirs.at(Math.min(unread, theirs.length) - 1);
  return first === undefined ? null : { id: first.id, count: unread };
}

/**
 * What's written in a chat, or in a thread of one, over the box you write in: the newest at the
 * bottom, on the drawn wall. The page around it gives the bar at the top.
 */
export function ChatRoom({
  feed,
  chatId,
  chatName,
  since,
  isGroup,
  isThread = false,
  goTo,
  welcome = null,
  closed,
}: {
  feed: ChatFeed;
  chatId: string;
  chatName: string;
  /** You read it from here on. */
  since: number;
  isGroup: boolean;
  isThread?: boolean;
  /** A message to open at, from a search. */
  goTo?: string;
  /** Cadence's, in the team's chat. */
  welcome?: ChatMessage | null;
  /** Why nothing can be written in it now; null when it can. */
  closed: string | null;
}): JSX.Element {
  const view = useView(feed);
  const me = useSignedInUser()._id;
  const names = useNames();
  const nameOf = (id: Id<"users">) => names(id);
  const createTalk = useMutation(api.talks.create);
  const router = useRouter();
  const toast = useToast();
  const now = useNow();
  const c = usePageColors();
  const chat = useChatColors();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const keyboardShown = useKeyboardShown();
  const list = useRef<FlatList<ChatMessage>>(null);

  const [newFrom] = useState(() => (isThread ? null : firstUnread(view, me)));
  const [isAway, setIsAway] = useState(false);
  const [target, setTarget] = useState<string | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const missed = useRef(false);
  const [held, setHeld] = useState<{
    message: ChatMessage;
    isFirst: boolean;
    anchor: Anchor;
  } | null>(null);
  const [aside, setAside] = useState<{ kind: "reply" | "edit"; message: ChatMessage } | null>(null);
  const [card, setCard] = useState<"add" | "task" | "poll" | null>(null);
  const adding = useRef<ChatAddition | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [file, setFile] = useState<ChatFile | null>(null);
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [point, setPoint] = useState<string | null>(null);

  const messages = withWelcome(
    view.messages.filter(({ at }) => at >= since),
    welcome,
    view
  );
  const newest = messages[0];

  useNoCapture();
  useEffect(() => feed.open(), [feed]);
  useEffect(() => stopVoice, []);

  // Looking at the newest is reading it, what arrives meanwhile included.
  const isReading = isFocused && !isAway && !view.hasNewer && view.unread > 0;
  useEffect(() => {
    if (isReading) feed.markRead();
  }, [isReading, newest?.id, feed]);

  // Someone listening rather than looking hears what comes in.
  const spokenId = useRef(newest?.id);
  useEffect(() => {
    if (newest === undefined || newest.id === spokenId.current) return;
    spokenId.current = newest.id;
    if (isFocused && newest.from !== me && newest.event === null && !newest.isDeleted) {
      AccessibilityInfo.announceForAccessibility(
        `${firstName(names(newest.from))}: ${newest.words}`
      );
    }
  }, [newest, isFocused, me, names]);

  const open = useCallback(
    async (messageId: string) => {
      if (await feed.goTo(messageId)) setTarget(messageId);
      else toast("That message isn't there any more", "problem");
    },
    [feed, toast]
  );
  useEffect(() => {
    if (goTo === undefined) return;
    // Once the page has slid in.
    const timer = setTimeout(() => void open(goTo), 350);
    return () => clearTimeout(timer);
  }, [goTo, open]);
  // It's loaded: go there and light it up for a moment.
  const targetAt = target === null ? -1 : messages.findIndex(({ id }) => id === target);
  useEffect(() => {
    if (targetAt < 0) return;
    // Rows it hasn't drawn yet have no place to go to: each try draws more of the way there, and
    // once it's drawn the last one lands on it.
    let tries = 0;
    const go = setInterval(() => {
      tries += 1;
      list.current?.scrollToIndex({ index: targetAt, viewPosition: 0.5, animated: false });
      if ((!missed.current && tries > 1) || tries > 40) {
        setLit(target);
        setTarget(null);
      }
      missed.current = false;
    }, 70);
    return () => clearInterval(go);
  }, [targetAt, target]);
  useEffect(() => {
    if (lit === null) return;
    const timer = setTimeout(() => setLit(null), LIT_MS);
    return () => clearTimeout(timer);
  }, [lit]);

  // Cadence's welcome is taller than the screen: once it has come, it's read from its first line.
  const reduceMotion = useReducedMotion();
  const isWelcomeOld = useRef(welcome !== null);
  const welcomeAt = messages.findIndex(({ from }) => from === CADENCE);
  useEffect(() => {
    if (welcomeAt < 0 || isWelcomeOld.current) return;
    const timer = setTimeout(() => {
      isWelcomeOld.current = true;
      // The list is upside down: 1 is the top of the screen.
      list.current?.scrollToIndex({ index: welcomeAt, viewPosition: 1, animated: !reduceMotion });
    }, 500);
    return () => clearTimeout(timer);
  }, [welcomeAt, reduceMotion]);

  async function toNewest() {
    if (view.hasNewer) await feed.toNewest();
    list.current?.scrollToOffset({ offset: 0, animated: true });
  }
  const failed = () => toast(NOT_DONE, "problem");

  function send(out: Omit<Outgoing, "replyTo">) {
    feed.send({ ...out, replyTo: aside?.kind === "reply" ? aside.message : undefined });
    if (aside?.kind === "reply") setAside(null);
    if (isAway) void toNewest();
  }

  async function add(what: ChatAddition) {
    const refused = (why: string) => toast(why, "problem");
    try {
      if (what === "task" || what === "poll") setCard(what);
      else if (what === "file") {
        const file = await pickFile(refused);
        if (file !== null) send({ file });
      } else {
        for (const one of await pickPhotos(what, refused)) send({ photo: one });
      }
    } catch {
      refused("Couldn't open it. Try again.");
    }
  }

  function choose(choice: MenuChoice, message: ChatMessage) {
    const { id, text } = message;
    if (choice === "reply" || choice === "edit") setAside({ kind: choice, message });
    else if (choice === "thread") openThread(id);
    else if (choice === "point") setPoint(text);
    else if (choice === "task") {
      const title = text.slice(0, TALK_LIMITS.title);
      router.push({ pathname: "/tasks/new", params: { title } });
    } else if (choice === "retry") feed.retry(id);
    else if (choice === "pin") {
      feed
        .pin(id, !message.isPinned)
        .then(() => toast(message.isPinned ? "Unpinned" : "Pinned"))
        .catch(failed);
    } else if (choice === "endPoll" && message.poll !== null) {
      feed
        .endPoll(message.poll.id)
        .then(() => toast("Poll ended"))
        .catch(failed);
    } else if (choice === "delete") {
      // It never went, so there's nothing to take back from anyone.
      if (message.state === "failed") feed.forget(id);
      else setToDelete(id);
    }
  }
  const openThread = (messageId: string) =>
    router.push({
      pathname: "/chats/[chatId]/thread/[messageId]",
      params: { chatId, messageId },
    });

  function choicesFor(message: ChatMessage): MenuChoice[] {
    // Only on this phone, so there's nothing to reply to or react to.
    if (message.from === CADENCE) return [];
    const isMine = message.from === me;
    if (message.state === "failed") return ["retry", "delete"];
    if (message.state === "sending") return [];
    const age = now - message.at;
    const all: [MenuChoice, boolean][] = [
      ["reply", closed === null],
      ["thread", !isThread && closed === null],
      ["edit", isMine && message.text !== "" && age < CHAT_LIMITS.editMinutes * 60_000],
      ["task", message.text !== ""],
      ["point", message.text !== ""],
      ["pin", !isThread],
      ["endPoll", isMine && message.poll !== null && !message.poll.isClosed],
      ["delete", isMine && age < CHAT_LIMITS.deleteMinutes * 60_000],
    ];
    return all.filter(([, can]) => can).map(([choice]) => choice);
  }

  /** "Seen by Ama and Kofi", under your own message's menu. */
  function noteFor(message: ChatMessage): string | null {
    if (message.state === "failed") return "This one didn't go.";
    if (message.from !== me || view.readers.length === 0 || isThread) return null;
    const seen = view.readers.filter(({ readAt }) => readAt >= message.at);
    if (!isGroup) return seen.length > 0 ? "Seen" : "Not seen yet";
    if (seen.length === 0) return "Nobody has seen it yet";
    if (seen.length === view.readers.length) return "Seen by everyone";
    return seen.length <= 3
      ? `Seen by ${listNames(seen.map(({ userId }) => firstName(names(userId))))}`
      : `Seen by ${seen.length} of ${view.readers.length} people`;
  }

  const mineOn = (message: ChatMessage) =>
    message.reactions.find(({ userId }) => userId === me)?.as;
  const react = (message: ChatMessage, as: Reaction) => {
    feed.react(message, as).catch(failed);
  };

  const bubble = (message: ChatMessage, isFirst: boolean, actions: BubbleActions, copy = false) => {
    const isEarlier = message.answers !== null && message.answers.at < since;
    return (
      <Bubble
        // Written before you were added: that you weren't there for it is all you're told.
        message={
          isEarlier && message.answers !== null
            ? { ...message, answers: { ...message.answers, words: "An earlier message" } }
            : message
        }
        isMine={message.from === me}
        isFirst={isFirst}
        isGroup={isGroup}
        receipt={
          message.from !== me || message.isDeleted
            ? null
            : // Nobody's place in a thread is kept, so there it only says it went.
              receiptOf(message, isThread ? [] : view.readers)
        }
        nameOf={nameOf}
        actions={actions}
        isPreview={copy}
        hidesReplies={isThread}
      />
    );
  };
  const actionsFor = (message: ChatMessage, onHold: () => void): BubbleActions => ({
    onHold,
    onOpenPhoto: (uri) => {
      Keyboard.dismiss();
      setPhoto(uri);
    },
    onOpenFile: (one) => {
      Keyboard.dismiss();
      setFile(one);
    },
    onOpenQuote: (id) => {
      if (message.answers !== null && message.answers.at >= since) void open(id);
    },
    onOpenThread: () => openThread(message.id),
    onVote: (optionId) => {
      tick();
      feed.vote(message, optionId).catch(failed);
    },
  });
  const hold = (message: ChatMessage, isFirst: boolean) => (anchor: Anchor) => {
    if (message.isDeleted || choicesFor(message).length === 0) return;
    tick();
    Keyboard.dismiss();
    setHeld({ message, isFirst, anchor });
  };

  const asideFor: Aside | null =
    aside === null
      ? null
      : {
          kind: aside.kind,
          id: aside.message.id,
          title:
            aside.kind === "edit"
              ? "Change your message"
              : aside.message.from === me
                ? "Reply to yourself"
                : `Reply to ${firstName(names(aside.message.from))}`,
          words: aside.message.words,
        };
  const { parent, pinned } = view;
  const showsPinned = !isThread && pinned !== null && !pinned.isDeleted && pinned.at >= since;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ChatWall />
      {showsPinned ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pinned: ${pinned.words}`}
          accessibilityHint="Goes to it"
          onPress={() => void open(pinned.id)}
          style={({ pressed }) => ({
            minHeight: 48,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            paddingHorizontal: 18,
            paddingVertical: 8,
            backgroundColor: c.page,
            borderBottomWidth: 1,
            borderBottomColor: c.hairline,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Sym symbol={symbols.pin} size={16} color={c.muted} />
          <Text
            numberOfLines={1}
            style={{ flex: 1, fontFamily: fonts.medium, fontSize: 14, color: c.text }}
          >
            {pinned.words}
          </Text>
        </Pressable>
      ) : null}

      <View style={{ flex: 1 }}>
        <FlatList
          ref={list}
          // Upside down, so it starts at the newest and stays there as more come.
          inverted
          data={messages}
          keyExtractor={({ id }) => id}
          extraData={lit}
          initialNumToRender={18}
          windowSize={11}
          onEndReached={() => feed.older()}
          onEndReachedThreshold={0.6}
          onStartReached={() => feed.newer()}
          onStartReachedThreshold={0.4}
          onScroll={({ nativeEvent }) => setIsAway(nativeEvent.contentOffset.y > AWAY)}
          scrollEventThrottle={64}
          onScrollToIndexFailed={({ index, highestMeasuredFrameIndex, averageItemLength }) => {
            missed.current = true;
            // As far as it has drawn, so what comes after is drawn next.
            const drawn = Math.min(index, highestMeasuredFrameIndex + 1);
            list.current?.scrollToOffset({ offset: drawn * averageItemLength, animated: false });
          }}
          // Reading further up, a new message doesn't move what you're reading.
          maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 80 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={{
            width: "100%",
            maxWidth: MAX_BOARD_WIDTH,
            alignSelf: "center",
            paddingHorizontal: 10,
            paddingVertical: 10,
          }}
          ListFooterComponent={
            <View style={{ paddingBottom: 6 }}>
              {!view.isAll ? (
                <ActivityIndicator
                  color={chat.theirs.muted}
                  accessibilityLabel="Loading messages"
                  style={{ paddingVertical: 14 }}
                />
              ) : parent !== null ? (
                <View>
                  {bubble(
                    parent,
                    true,
                    actionsFor(parent, () => undefined)
                  )}
                  <ChatLine>{messages.length === 0 ? "No replies yet" : "Replies"}</ChatLine>
                </View>
              ) : messages.length === 0 ? (
                <ChatLine>
                  {isGroup
                    ? "Nothing written yet. Say hello."
                    : "Only the two of you can read this."}
                </ChatLine>
              ) : null}
            </View>
          }
          renderItem={({ item, index }) => {
            // Newest first: the one before it in time is the next in the list.
            const before = messages[index + 1];
            const isNewDay = before === undefined || !isSameDay(before.at, item.at);
            const isFirst =
              isNewDay ||
              before.from !== item.from ||
              before.event !== null ||
              newFrom?.id === item.id;
            return (
              <View>
                {isNewDay ? <ChatLine>{dayName(item.at, now)}</ChatLine> : null}
                {newFrom?.id === item.id ? <NewLine count={newFrom.count} /> : null}
                {item.event !== null ? (
                  <ChatLine>{eventLine(item, nameOf)}</ChatLine>
                ) : (
                  <PopIn arrives={() => feed.arrives(item)} isMine={item.from === me}>
                    <MessageRow
                      isLit={lit === item.id}
                      isStill={
                        closed !== null ||
                        item.isDeleted ||
                        item.state !== "sent" ||
                        item.from === CADENCE
                      }
                      onReply={() => setAside({ kind: "reply", message: item })}
                      onHold={hold(item, isFirst)}
                    >
                      {(onHold) => bubble(item, isFirst, actionsFor(item, onHold))}
                    </MessageRow>
                  </PopIn>
                )}
              </View>
            );
          }}
        />
        {isAway || view.hasNewer ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              view.unread > 0 ? `${view.unread} new, go to the newest` : "Go to the newest"
            }
            hitSlop={6}
            onPress={() => void toNewest()}
            style={({ pressed }) => ({
              position: "absolute",
              right: 12,
              bottom: 12,
              width: 42,
              height: 42,
              borderRadius: 21,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: chat.theirs.fill,
              boxShadow: "0 2px 10px rgba(0,0,0,0.2)",
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Sym symbol={symbols.down} size={18} color={chat.theirs.ink} weight="semibold" />
            {view.unread > 0 ? (
              <View
                style={{
                  position: "absolute",
                  top: -8,
                  minWidth: 20,
                  height: 20,
                  borderRadius: 10,
                  paddingHorizontal: 5,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: chat.send,
                }}
              >
                <Text
                  allowFontScaling={false}
                  style={{ fontFamily: fonts.bold, fontSize: 12, color: chat.onSend }}
                >
                  {view.unread}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}
      </View>

      <View
        style={{
          width: "100%",
          maxWidth: MAX_BOARD_WIDTH,
          alignSelf: "center",
          paddingHorizontal: 10,
          paddingTop: 6,
          paddingBottom: keyboardShown ? 8 : insets.bottom + 8,
        }}
      >
        {closed !== null ? (
          <ChatLine>{closed}</ChatLine>
        ) : (
          <Composer
            draftKey={`${me}/${chatId}${isThread ? `/${parent?.id ?? ""}` : ""}`}
            label={isThread ? "Reply in the thread" : "Message"}
            aside={asideFor}
            editing={aside?.kind === "edit" ? aside.message.text : null}
            onTyping={(isTyping) => (isTyping ? feed.typed() : feed.stoppedTyping())}
            onSend={(text) => {
              if (aside?.kind !== "edit") {
                send({ text });
                return;
              }
              feed.edit(aside.message.id, text).catch(failed);
              setAside(null);
            }}
            onVoice={(voice) => send({ voice })}
            onAdd={() => {
              Keyboard.dismiss();
              setCard("add");
            }}
            onCamera={() => void add("camera")}
            onDropAside={() => setAside(null)}
            onRefused={(why) => toast(why, "problem")}
          />
        )}
      </View>

      {held === null ? null : (
        <MessageMenu
          anchor={held.anchor}
          isMine={held.message.from === me}
          mine={mineOn(held.message)}
          choices={choicesFor(held.message)}
          isPinned={held.message.isPinned}
          canReact={held.message.state === "sent"}
          note={noteFor(held.message)}
          preview={bubble(
            held.message,
            held.isFirst,
            actionsFor(held.message, () => undefined),
            true
          )}
          onReact={(as) => react(held.message, as)}
          onChoose={(choice) => choose(choice, held.message)}
          onClose={() => setHeld(null)}
        />
      )}
      {card === "add" ? (
        <AddCard
          onChoose={(what) => {
            adding.current = what;
          }}
          onClose={() => {
            const what = adding.current;
            adding.current = null;
            setCard(null);
            // The camera, the photos and the next card wait for this one to leave.
            if (what !== null) setTimeout(() => void add(what), 60);
          }}
        />
      ) : null}
      {card === "task" ? (
        <TaskSheet onPick={(taskId) => send({ taskId })} onClose={() => setCard(null)} />
      ) : null}
      {card === "poll" ? (
        <PollSheet
          onAsk={(question, options, isMany) => feed.ask(question, options, isMany)}
          onClose={() => setCard(null)}
        />
      ) : null}
      {photo === null ? null : <PhotoView uri={photo} onClose={() => setPhoto(null)} />}
      {file === null ? null : <FileView file={file} onClose={() => setFile(null)} />}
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
              await feed.remove(toDelete);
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
              title: `${chatName} chat`,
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

/** A message in the list: swiped to answer, held for its menu (which has to know where it is). */
function MessageRow({
  isLit,
  isStill,
  onReply,
  onHold,
  children,
}: {
  /** Just come to from a quote or a search. */
  isLit: boolean;
  isStill: boolean;
  onReply: () => void;
  onHold: (anchor: Anchor) => void;
  children: (onHold: () => void) => JSX.Element;
}): JSX.Element {
  const { send } = useChatColors();
  const [row, setRow] = useState<ComponentRef<typeof View> | null>(null);
  const measure = () =>
    row?.measureInWindow((x, y, width, height) => onHold({ x, y, width, height }));
  return (
    <SwipeReply isOff={isStill} onReply={onReply}>
      <View
        ref={setRow}
        collapsable={false}
        style={{
          marginHorizontal: -10,
          paddingHorizontal: 10,
        }}
      >
        {isLit ? (
          <View
            style={{ ...StyleSheet.absoluteFill, backgroundColor: send, opacity: 0.2 }}
            pointerEvents="none"
          />
        ) : null}
        {children(measure)}
      </View>
    </SwipeReply>
  );
}
