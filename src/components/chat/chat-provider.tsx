import { useAction, useQuery } from "convex/react";
import { useEffect, useState, type JSX, type ReactNode } from "react";
import { AppState } from "react-native";

import { api } from "@convex/_generated/api";

import { ChatContext } from "./chats";
import { ChatConnection } from "./connection";

/** Keeps the chats connected while someone on a team is signed in and the app is on the screen. */
export function ChatProvider({ children }: { children: ReactNode }): JSX.Element {
  const connect = useAction(api.stream.connect);
  const rows = useQuery(api.chats.list);
  const [connection] = useState(() => new ChatConnection(() => connect({})));

  useEffect(() => connection.start(), [connection]);
  useEffect(() => {
    // "inactive" is only a glance away (the app switcher, a call coming in): that stays connected.
    const state = AppState.addEventListener("change", (now) => {
      connection.setActive(now !== "background");
    });
    return () => state.remove();
  }, [connection]);
  useEffect(() => {
    connection.want((rows ?? []).flatMap(({ streamId }) => (streamId === null ? [] : [streamId])));
  }, [connection, rows]);

  return <ChatContext value={connection}>{children}</ChatContext>;
}
