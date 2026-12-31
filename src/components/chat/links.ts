/** Words cut where a web address starts and ends, so it can be opened. Only http and https. */
export function splitLinks(words: string): { text: string; url?: string }[] {
  const parts: { text: string; url?: string }[] = [];
  let from = 0;
  for (const match of words.matchAll(/https?:\/\/\S+/gi)) {
    // The full stop or bracket after an address belongs to the sentence.
    const url = match[0].replace(/[.,;:!?'")\]}>]+$/, "");
    if (!/^https?:\/\/[^/]/i.test(url)) continue;
    if (match.index > from) parts.push({ text: words.slice(from, match.index) });
    parts.push({ text: url, url });
    from = match.index + url.length;
  }
  if (from < words.length) parts.push({ text: words.slice(from) });
  return parts;
}
