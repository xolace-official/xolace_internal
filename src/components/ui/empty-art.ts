/**
 * The pictures for a page with nothing on it yet, as shapes on a 180 × 150 square, so they take the
 * theme's colours (empty-state.tsx draws them). Ink lines on pale shapes, with one touch of blue.
 */
type Tone = "ink" | "page" | "pale" | "blue" | "onBlue";
export type Shape = { d: string; fill?: Tone; line?: Tone; width?: number };

const rect = (x: number, y: number, w: number, h: number, r: number): string =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}` +
  `h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const circle = (x: number, y: number, r: number): string =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

/** Behind each one: a soft shape, and a few sparks. */
const BACKDROP: Shape[] = [
  {
    d: "M22 82C16 42 52 12 94 16C138 20 168 46 162 86C157 122 126 138 88 136C50 134 27 116 22 82Z",
    fill: "pale",
  },
  { d: "M20 34v10M15 39h10", line: "ink", width: 2.5 },
  { d: "M160 116v10M155 121h10", line: "ink", width: 2.5 },
  { d: circle(152, 24, 3.5), fill: "ink" },
  { d: circle(28, 126, 3), fill: "ink" },
];

const ART = {
  /** A folder with two cards coming out of it. */
  features: [
    { d: "M58 58l12-34a6 6 0 0 1 8-3l38 14a6 6 0 0 1 3 8l-8 22z", fill: "page", line: "ink" },
    { d: rect(72, 34, 58, 44, 6), fill: "page", line: "ink" },
    { d: "M82 46h26M82 56h16", line: "ink" },
    {
      d: "M40 60a7 7 0 0 1 7-7h24l9 10h54a7 7 0 0 1 7 7v42a8 8 0 0 1-8 8H48a8 8 0 0 1-8-8z",
      fill: "blue",
      line: "ink",
    },
    { d: "M54 104h26", line: "onBlue" },
  ],
  /** A clipboard with the first thing ticked. */
  tasks: [
    { d: rect(54, 26, 72, 96, 11), fill: "page", line: "ink" },
    { d: rect(74, 17, 32, 18, 7), fill: "ink" },
    { d: circle(71, 56, 8), fill: "blue" },
    { d: "M67 56l3 3 5-6", line: "onBlue", width: 2.5 },
    { d: "M87 56h26", line: "ink" },
    { d: circle(71, 79, 7), line: "ink", width: 2.5 },
    { d: "M87 79h20", line: "ink" },
    { d: circle(71, 102, 7), line: "ink", width: 2.5 },
    { d: "M87 102h24", line: "ink" },
  ],
  /** An empty tray, all of it checked. */
  check: [
    {
      d: "M42 88l14-38a6 6 0 0 1 6-4h56a6 6 0 0 1 6 4l14 38v26a8 8 0 0 1-8 8H50a8 8 0 0 1-8-8z",
      fill: "page",
      line: "ink",
    },
    { d: "M42 88h28a4 4 0 0 1 4 4a16 14 0 0 0 32 0a4 4 0 0 1 4-4h28", line: "ink" },
    { d: circle(90, 44, 23), fill: "blue", line: "ink" },
    { d: "M80 45l7 7 13-15", line: "onBlue", width: 4 },
  ],
  /** A light bulb. */
  ideas: [
    { d: "M76 100c0-12-16-18-16-38a30 30 0 0 1 60 0c0 20-16 26-16 38z", fill: "blue", line: "ink" },
    { d: "M82 72l8 8 8-8M90 80v18", line: "onBlue" },
    { d: rect(76, 100, 28, 18, 6), fill: "page", line: "ink" },
    { d: "M77 109h26", line: "ink", width: 2.5 },
    { d: "M46 62h-8M142 62h-8M58 30l-6-6M122 30l6-6", line: "ink" },
  ],
  /** Two people talking. */
  talks: [
    {
      d: "M46 26h62a12 12 0 0 1 12 12v28a12 12 0 0 1-12 12H72l-16 14V78H46a12 12 0 0 1-12-12V38a12 12 0 0 1 12-12z",
      fill: "page",
      line: "ink",
    },
    { d: "M50 44h52M50 58h32", line: "ink" },
    {
      d: "M92 66h44a11 11 0 0 1 11 11v24a11 11 0 0 1-11 11h-5v13l-15-13H92a11 11 0 0 1-11-11V77a11 11 0 0 1 11-11z",
      fill: "blue",
      line: "ink",
    },
    { d: `${circle(100, 89, 3.5)}${circle(114, 89, 3.5)}${circle(128, 89, 3.5)}`, fill: "onBlue" },
  ],
  /** An open book and a pencil. */
  logs: [
    {
      d: "M90 44c-12-9-30-11-50-9v72c20-2 38 0 50 9c12-9 30-11 50-9V35c-20-2-38 0-50 9z",
      fill: "page",
      line: "ink",
    },
    { d: "M90 44v72", line: "ink" },
    { d: "M52 54c9 0 17 1 26 5M52 70c9 0 17 1 26 5", line: "ink", width: 2.5 },
    { d: "M103 96l6-19 32-42a6 6 0 0 1 9-1l5 4a6 6 0 0 1 1 9l-32 41z", fill: "blue", line: "ink" },
    { d: "M103 96l6-19 14 11z", fill: "page", line: "ink" },
  ],
  /** A letter coming out of its envelope. */
  feedback: [
    { d: "M44 66l46-34 46 34v48a8 8 0 0 1-8 8H52a8 8 0 0 1-8-8z", fill: "page", line: "ink" },
    { d: rect(60, 20, 60, 74, 8), fill: "blue", line: "ink" },
    { d: "M90 66c-11-8-16-13-16-19a8 8 0 0 1 16-3a8 8 0 0 1 16 3c0 6-5 11-16 19z", fill: "onBlue" },
    { d: "M44 68l46 32 46-32v46a8 8 0 0 1-8 8H52a8 8 0 0 1-8-8z", fill: "page", line: "ink" },
    { d: "M47 119l30-28M133 119l-30-28", line: "ink" },
  ],
  /** A bell. */
  activity: [
    { d: circle(90, 114, 10), fill: "ink" },
    {
      d: "M90 26c-21 0-33 15-33 35v22l-11 17a4 4 0 0 0 3 7h82a4 4 0 0 0 3-7l-11-17V61c0-20-12-35-33-35z",
      fill: "blue",
      line: "ink",
    },
    { d: "M90 26v-9", line: "ink", width: 5 },
    { d: "M70 62c0-13 7-21 17-23", line: "onBlue" },
    { d: "M38 46c-5 8-7 17-5 27M142 46c5 8 7 17 5 27", line: "ink" },
  ],
  /** A free day on the calendar. */
  week: [
    { d: rect(44, 30, 92, 88, 11), fill: "page", line: "ink" },
    { d: "M44 54V41a11 11 0 0 1 11-11h70a11 11 0 0 1 11 11v13z", fill: "blue", line: "ink" },
    { d: "M66 22v16M114 22v16", line: "ink", width: 5 },
    {
      d: `${circle(64, 72, 4)}${circle(81, 72, 4)}${circle(99, 72, 4)}${circle(116, 72, 4)}${circle(64, 92, 4)}`,
      fill: "ink",
    },
    { d: "M80 96l9 9 19-21", line: "blue", width: 6 },
  ],
} satisfies Record<string, Shape[]>;

export type ArtName = keyof typeof ART;

export const artShapes = (name: ArtName): readonly Shape[] => [...BACKDROP, ...ART[name]];
