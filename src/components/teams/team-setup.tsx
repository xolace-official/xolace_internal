import { useMutation } from "convex/react";
import { useState, type JSX, type ReactNode } from "react";
import { View } from "react-native";

import { api } from "@convex/_generated/api";
import { PICTURE_NEEDED_MESSAGE, PROFILE_LIMITS, TEAM_LIMITS } from "@convex/lib/constants";

import { useIsOffline } from "@/components/offline-banner";
import { InviteSheet } from "@/components/people/invite-sheet";
import { Field } from "@/components/planning/field";
import { FormError } from "@/components/planning/form-error";
import { DETAILS } from "@/components/settings/account-sheets";
import { YourLogo, YourPicture } from "@/components/settings/your-picture";
import { Page } from "@/components/ui/page";
import { LinkButton, PillButton } from "@/components/ui/pill-button";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { useSignedInUser, type CurrentUser } from "@/lib/use-current-user";

import { MessagePage } from "./message-page";
import { TeamLogo } from "./team-logo";
import { TEAM_DETAILS } from "./team-details";

const STEPS = 4;

/**
 * A new team's head, after joining (step 1, app/(auth)/about-you.tsx): their own profile, the
 * team's, how to reach it, then "ready". Shown instead of the app until it's done. Each step is
 * saved as they go, so closing the app and coming back carries on from there.
 */
export function TeamSetup({ team }: { team: NonNullable<CurrentUser["team"]> }): JSX.Element {
  const user = useSignedInUser();
  const saveProfile = useMutation(api.myTeam.saveProfile);
  const saveTeam = useMutation(api.myTeam.saveTeam);
  const finish = useMutation(api.myTeam.finishSetup);
  const [step, setStep] = useState(Math.min(team.setupStep ?? 2, STEPS));
  const [title, setTitle] = useState(user.title);
  const [about, setAbout] = useState(user.about);
  const [name, setName] = useState(team.name);
  const [teamAbout, setTeamAbout] = useState(team.about);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [domain, setDomain] = useState("");

  if (team.status === "active") return <TeamReady name={team.name} logo={team.logo} />;

  if (step === 2) {
    return (
      <StepPage
        key="you"
        at={2}
        title="Your profile"
        subtitle="This is you: add a picture and what you do. Your team comes next."
        button="Next"
        problem={
          user.picture === null
            ? PICTURE_NEEDED_MESSAGE
            : title.trim() === ""
              ? "Say what you do, e.g. CEO."
              : null
        }
        onSave={() => saveProfile({ title, about })}
        onSaved={() => setStep(3)}
      >
        <YourPicture />
        <Field
          label={DETAILS.title.label}
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. CEO"
          maxLength={PROFILE_LIMITS.title}
        />
        <Field
          label={`${DETAILS.about.label} (you can do this later)`}
          value={about}
          onChangeText={setAbout}
          placeholder="A line your team will see"
          maxLength={PROFILE_LIMITS.about}
        />
      </StepPage>
    );
  }
  if (step === 3) {
    return (
      <StepPage
        key="team"
        at={3}
        title="Your team's profile"
        subtitle="What your people will see."
        button="Next"
        problem={name.trim() === "" ? "Enter your team's name." : null}
        onBack={() => setStep(2)}
        onSave={() => saveTeam({ name, about: teamAbout })}
        onSaved={() => setStep(4)}
      >
        <YourLogo name={name} logo={team.logo} />
        <Field
          label={TEAM_DETAILS.name.label}
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          maxLength={TEAM_LIMITS.name}
        />
        <Field
          label={`${TEAM_DETAILS.about.label} (you can do this later)`}
          value={teamAbout}
          onChangeText={setTeamAbout}
          placeholder={TEAM_DETAILS.about.example}
          maxLength={TEAM_LIMITS.about}
        />
      </StepPage>
    );
  }
  return (
    <StepPage
      key="reach"
      at={4}
      title="How to reach your team"
      subtitle="All of it can wait. You'll find it under Your team."
      button="Finish"
      problem={null}
      onBack={() => setStep(3)}
      // The server opens the team, and "ready" takes this page's place.
      onSave={() => finish({ phone, email, domain })}
    >
      <Field
        label={TEAM_DETAILS.phone.label}
        value={phone}
        onChangeText={setPhone}
        placeholder={TEAM_DETAILS.phone.example}
        maxLength={TEAM_LIMITS.phone}
        {...TEAM_DETAILS.phone.input}
      />
      <Field
        label={TEAM_DETAILS.email.label}
        value={email}
        onChangeText={setEmail}
        placeholder={TEAM_DETAILS.email.example}
        maxLength={TEAM_LIMITS.email}
        {...TEAM_DETAILS.email.input}
      />
      <Field
        label={TEAM_DETAILS.domain.label}
        hint={TEAM_DETAILS.domain.hint}
        value={domain}
        onChangeText={setDomain}
        placeholder={TEAM_DETAILS.domain.example}
        maxLength={TEAM_LIMITS.domain}
        {...TEAM_DETAILS.domain.input}
      />
    </StepPage>
  );
}

function StepPage({
  at,
  title,
  subtitle,
  button,
  problem,
  onBack,
  onSave,
  onSaved,
  children,
}: {
  at: number;
  title: string;
  subtitle: string;
  button: string;
  /** Why it can't go on yet. */
  problem: string | null;
  onBack?: () => void;
  onSave: () => Promise<unknown>;
  onSaved?: () => void;
  children: ReactNode;
}): JSX.Element {
  const isOffline = useIsOffline();
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  async function next() {
    if (isBusy) return;
    if (problem !== null || isOffline) {
      setError(problem ?? OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsBusy(true);
    try {
      await onSave();
      onSaved?.();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <Page
      isForm
      title={title}
      subtitle={subtitle}
      step={{ at, of: STEPS }}
      leading={onBack === undefined || isBusy ? undefined : { kind: "back", onPress: onBack }}
      footer={
        <View style={{ gap: 12 }}>
          <FormError message={error} />
          <PillButton label={button} isLoading={isBusy} onPress={() => void next()} />
        </View>
      }
    >
      <View style={{ gap: 26, paddingTop: 12 }}>{children}</View>
    </Page>
  );
}

/** Done: bring people in, or look around. Shown once. */
function TeamReady({ name, logo }: { name: string; logo: string | null }): JSX.Element {
  const seen = useMutation(api.myTeam.seenReady);
  const [isInviting, setIsInviting] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function leave() {
    setError(null);
    setIsLeaving(true);
    try {
      // The app takes this page's place once the server has it.
      await seen({});
    } catch (e) {
      setError(getErrorMessage(e));
      setIsLeaving(false);
    }
  }

  return (
    <>
      <MessagePage
        art={<TeamLogo size={96} name={name} logo={logo} />}
        title={`${name} is ready`}
        message="You're the head of the team. You decide who joins and what they can do."
      >
        <FormError message={error} />
        <PillButton label="Invite your people" onPress={() => setIsInviting(true)} />
        <LinkButton
          label={isLeaving ? "Opening…" : "Go to the Board"}
          onPress={() => void leave()}
        />
      </MessagePage>
      {isInviting ? <InviteSheet onClose={() => setIsInviting(false)} /> : null}
    </>
  );
}
