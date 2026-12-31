import type { JSX } from "react";
import { View } from "react-native";

import { longDate } from "@convex/lib/dates";

import { FormError } from "@/components/planning/form-error";
import { SwitchAccount } from "@/components/settings/switch-account";
import { useSignOut } from "@/components/settings/use-sign-out";
import { PillButton } from "@/components/ui/pill-button";
import { Sym, symbols } from "@/components/ui/sym";
import { usePageColors } from "@/components/ui/theme";
import type { CurrentUser } from "@/lib/use-current-user";

import { MessagePage } from "./message-page";
import { useTeamCopy } from "./use-team-copy";

/**
 * Instead of the app, while someone's team can't be used: it's paused, closing, or its head hasn't
 * finished setting it up. Its head can still take a copy of everything.
 */
export function TeamClosed({
  team,
  isHead,
}: {
  team: NonNullable<CurrentUser["team"]>;
  isHead: boolean;
}): JSX.Element {
  const c = usePageColors();
  const { signOut, isSigningOut, error } = useSignOut();
  const copy = useTeamCopy();
  const head = team.headName?.trim().split(/\s+/)[0];
  const ask = head === undefined ? "" : ` Ask ${head}, the head of your team, when it's back.`;
  const until = team.closesAt === null ? "soon" : `on ${longDate(team.closesAt)}`;
  const [title, message] = {
    setup: [
      `${team.name} isn't ready yet`,
      `${head ?? "The head of your team"} is still setting it up. Come back in a little while.`,
    ],
    paused: [
      `${team.name} is paused`,
      isHead
        ? "Nobody can use it for now. Nothing is lost, and it comes back just as it was."
        : `Nothing is lost.${ask}`,
    ],
    closing: [
      `${team.name} is closing`,
      isHead
        ? `Everything is erased for good ${until}. Get a copy of your team's work before then.`
        : `Everything is erased for good ${until}.`,
    ],
    active: [team.name, ""],
  }[team.status];

  return (
    <MessagePage
      art={
        <View
          style={{
            width: 88,
            height: 88,
            borderRadius: 44,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.panel,
          }}
        >
          <Sym
            symbol={team.status === "setup" ? symbols.waitingLine : symbols.pause}
            size={38}
            color={c.text}
          />
        </View>
      }
      title={title}
      message={message}
    >
      <SwitchAccount isOverTabs />
      <FormError message={copy.error ?? error} />
      {isHead ? (
        <PillButton
          label="Get a copy of everything"
          hint="Opens it in your browser, to keep or print"
          isLoading={copy.isBusy}
          onPress={() => void copy.open()}
        />
      ) : null}
      <PillButton
        label="Log out"
        variant="secondary"
        isLoading={isSigningOut}
        onPress={() => void signOut()}
      />
    </MessagePage>
  );
}
