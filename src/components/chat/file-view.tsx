import { useEffect, useEffectEvent, useRef, useState, type JSX, type Ref } from "react";
import { Modal, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";

import { RoundButton } from "@/components/ui/round-button";
import { Spinner } from "@/components/ui/spinner";
import { symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useAnnounce } from "@/lib/use-announce";

import type { ChatFile } from "./feed";
import { fileKind } from "./file-kind";
import { playerPage } from "./player-page";
import { PhotoView } from "./photo-view";

const FAILED = "Couldn't open it. Check your connection and try again.";
const LOCKED = "This file is locked with a password, so Cadence can't show it.";
const IPHONE_ONLY =
  "This kind of file can only be shown on an iPhone for now. A PDF of it opens on every phone.";
const UNKNOWN = "Cadence can't show this kind of file yet.";
/** Handed to the page a piece at a time: one long line of 25 MB is more than some phones take. */
const PIECE = 512 * 1024;
/** Of a long list of words, as much as a phone can lay out. */
const MOST_WORDS = 200_000;

/** The file, read by the app itself: the page that shows it has no way to the internet. */
function read(url: string, as: "words" | "base64", then: (text: string | null) => void) {
  const request = new XMLHttpRequest();
  request.open("GET", url);
  request.responseType = as === "words" ? "text" : "blob";
  request.timeout = 60_000;
  request.onerror = request.ontimeout = () => then(null);
  request.onload = () => {
    if (request.status !== 200) then(null);
    else if (as === "words") then(request.responseText);
    else {
      const reader = new FileReader();
      reader.onerror = () => then(null);
      reader.onload = () => then(String(reader.result).split(",")[1] ?? null);
      reader.readAsDataURL(request.response as Blob);
    }
  };
  request.send();
  return () => {
    request.onload = request.onerror = request.ontimeout = null;
    request.abort();
  };
}

/** A file from a chat, shown inside Cadence, so it can't be saved, shared or captured from here. */
export function FileView({ file, onClose }: { file: ChatFile; onClose: () => void }): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const kind = fileKind(file.name, file.type);
  const why =
    kind === "none"
      ? UNKNOWN
      : kind === "office" && process.env.EXPO_OS !== "ios"
        ? IPHONE_ONLY
        : null;
  const [problem, setProblem] = useState<string | null>(why);
  const [isShown, setIsShown] = useState(false);
  useAnnounce(problem);
  if (kind === "photo") return <PhotoView uri={file.url} onClose={onClose} />;
  const parts = {
    url: file.url,
    onShown: () => setIsShown(true),
    onProblem: setProblem,
  };
  return (
    <Modal visible animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.page, paddingTop: insets.top + 8 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingLeft: 20,
            paddingRight: 20,
            paddingBottom: 12,
          }}
        >
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            ellipsizeMode="middle"
            style={{ flex: 1, fontFamily: fonts.bold, fontSize: 17, color: c.text }}
          >
            {file.name}
          </Text>
          <RoundButton symbol={symbols.close} label="Close the file" onPress={onClose} />
        </View>
        {problem !== null ? (
          <Text
            style={{
              padding: 20,
              fontFamily: fonts.medium,
              fontSize: 16,
              lineHeight: 23,
              color: c.muted,
            }}
          >
            {problem}
          </Text>
        ) : (
          <View style={{ flex: 1 }}>
            {kind === "text" ? (
              <Words {...parts} />
            ) : kind === "pdf" || kind === "word" || kind === "excel" ? (
              <Drawn {...parts} kind={kind} />
            ) : (
              <Page
                {...parts}
                source={
                  kind === "office"
                    ? { uri: file.url }
                    : {
                        html: playerPage(file.url, kind === "video", {
                          ink: c.text,
                          paper: c.page,
                        }),
                      }
                }
              />
            )}
            {isShown ? null : (
              <View
                pointerEvents="none"
                style={{ position: "absolute", inset: 0, paddingTop: 60, alignItems: "center" }}
              >
                <Spinner />
              </View>
            )}
          </View>
        )}
      </View>
    </Modal>
  );
}

/** Its types need the empty extra props said out loud. */
type Viewer = WebView<object>;

type Parts = {
  url: string;
  onShown: () => void;
  onProblem: (why: string) => void;
};

function Words({ url, onShown, onProblem }: Parts): JSX.Element | null {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const [words, setWords] = useState<string | null>(null);
  const got = useEffectEvent((text: string | null) => {
    if (text === null) return onProblem(FAILED);
    setWords(text);
    onShown();
  });
  useEffect(() => read(url, "words", (text) => got(text)), [url]);
  if (words === null) return null;
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40 }}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 23, color: c.text }}>
        {words.slice(0, MOST_WORDS)}
      </Text>
      {words.length > MOST_WORDS ? (
        <Text style={{ paddingTop: 16, fontFamily: fonts.bold, fontSize: 15, color: c.muted }}>
          The rest is too long to show here.
        </Text>
      ) : null}
    </ScrollView>
  );
}

type DrawnKind = "pdf" | "word" | "excel";
/** The page that draws each. Up to two megabytes, so loaded only once there's a file to show. */
const pageFor = async (kind: DrawnKind): Promise<string> =>
  kind === "pdf"
    ? (await import("./pdf-page")).PDF_PAGE
    : (await import("./office-page")).OFFICE_PAGE;

/** Drawn by a page of ours, the same on both phones: an iPhone's own would let its words be copied. */
function Drawn({ kind, url, onShown, onProblem }: Parts & { kind: DrawnKind }): JSX.Element | null {
  const page = useRef<Viewer>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const failed = useEffectEvent(() => onProblem(FAILED));
  useEffect(() => {
    let isOpen = true;
    pageFor(kind).then(
      (made) => {
        if (isOpen) setHtml(made);
      },
      () => failed()
    );
    return () => {
      isOpen = false;
    };
  }, [kind]);
  useEffect(() => {
    if (!isReady) return;
    return read(url, "base64", (data) => {
      if (data === null) return failed();
      for (let i = 0; i < data.length; i += PIECE) {
        page.current?.injectJavaScript(`add("${data.slice(i, i + PIECE)}");true;`);
      }
      page.current?.injectJavaScript(`show("${kind}");true;`);
    });
  }, [isReady, url, kind]);
  if (html === null) return null;
  return (
    <Page
      ref={page}
      url={url}
      source={{ html }}
      onReady={() => setIsReady(true)}
      onShown={onShown}
      onProblem={onProblem}
    />
  );
}

/** A web page with nowhere to go: no links out, nothing kept, no words to select. */
function Page({
  ref,
  url,
  source,
  onReady,
  onShown,
  onProblem,
}: Parts & {
  ref?: Ref<Viewer>;
  source: { html: string } | { uri: string };
  onReady?: () => void;
}): JSX.Element {
  const isOurs = "html" in source;
  const home = `${url.split("/", 3).join("/")}/`;
  return (
    <WebView<object>
      ref={ref}
      source={source}
      style={{ flex: 1, backgroundColor: "transparent" }}
      // Anything not on this list would be opened outside, so all of it is, and the next line decides.
      originWhitelist={["*"]}
      onShouldStartLoadWithRequest={(to) =>
        // The file itself, where it's kept; or a page of ours.
        isOurs ? /^(about|blob):/.test(to.url) : to.url.startsWith(home)
      }
      onMessage={({ nativeEvent: { data } }) => {
        if (data === "ready") onReady?.();
        else if (data === "shown") onShown();
        else if (data === "locked") onProblem(LOCKED);
        else if (data === "failed") onProblem(FAILED);
      }}
      onLoad={isOurs ? undefined : onShown}
      onError={() => onProblem(FAILED)}
      onHttpError={() => onProblem(FAILED)}
      onFileDownload={() => onProblem(UNKNOWN)}
      onContentProcessDidTerminate={() => onProblem(FAILED)}
      onRenderProcessGone={() => onProblem(FAILED)}
      javaScriptEnabled={isOurs}
      incognito
      cacheEnabled={false}
      sharedCookiesEnabled={false}
      thirdPartyCookiesEnabled={false}
      allowFileAccess={false}
      geolocationEnabled={false}
      setSupportMultipleWindows={false}
      textInteractionEnabled={false}
      allowsLinkPreview={false}
      menuItems={[]}
      allowsInlineMediaPlayback
      setDisplayZoomControls={false}
      dataDetectorTypes="none"
    />
  );
}
