/**
 * How a file is shown inside Cadence. `office`: PowerPoint and the old kinds of Word and Excel, which
 * only an iPhone can. `none`: nothing here can.
 */
export type FileKind =
  "pdf" | "word" | "excel" | "photo" | "text" | "video" | "sound" | "office" | "none";

const ENDINGS: Record<Exclude<FileKind, "none">, string> = {
  pdf: "pdf",
  photo: "jpg jpeg png gif webp heic heif bmp",
  text: "txt md csv tsv json xml log yml yaml ics vcf srt",
  video: "mp4 m4v mov webm",
  sound: "mp3 m4a aac wav ogg opus flac",
  word: "docx docm dotx",
  excel: "xlsx xlsm xltx",
  office: "doc xls xlsb ppt pptx rtf pages numbers key",
};

/** By the end of its name, or by what the phone it came from called it. */
export function fileKind(name: string, type: string): FileKind {
  const ending = /\.([a-z0-9]+)$/i.exec(name.trim())?.[1]?.toLowerCase();
  if (ending !== undefined) {
    for (const [kind, endings] of Object.entries(ENDINGS)) {
      if (endings.split(" ").includes(ending)) return kind as FileKind;
    }
  }
  if (type === "application/pdf") return "pdf";
  // A web page or a drawing can carry code: as far as we're concerned it's words.
  if (type === "image/svg+xml" || type.startsWith("text/")) return "text";
  if (type.startsWith("image/")) return "photo";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("audio/")) return "sound";
  if (type.endsWith("wordprocessingml.document")) return "word";
  if (type.endsWith("spreadsheetml.sheet")) return "excel";
  if (/msword|ms-excel|ms-powerpoint|officedocument/.test(type)) return "office";
  return "none";
}
