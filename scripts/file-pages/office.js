/* global docx, JSZip */
// Runs in the page that shows Word and Excel files (made by scripts/generate-file-pages.mjs). The app calls
// `add` with each piece of the file, then `show`. Whatever a file says only ever becomes text on the page.
(() => {
  const say = (what) => window.ReactNativeWebView?.postMessage(what);
  const MOST_ROWS = 1000;
  const MOST_COLUMNS = 60;
  const pieces = [];
  const box = document.getElementById("file");

  async function showWord(data) {
    document.body.className = "word";
    await docx.renderAsync(data, box, box, {
      className: "page",
      inWrapper: false,
      useBase64URL: true,
      renderAltChunks: false,
      ignoreLastRenderedPageBreak: false,
      // A sheet of paper shrunk to a phone can't be read: the words take the phone's width instead.
      ignoreWidth: true,
      ignoreHeight: true,
    });
    // Nothing in it leads anywhere.
    for (const link of box.querySelectorAll("a")) link.removeAttribute("href");
  }

  const all = (from, name) => [...from.getElementsByTagNameNS("*", name)];
  const one = (from, name) => from.getElementsByTagNameNS("*", name)[0];
  const isOn = (value) => value === "1" || value === "true";

  /** "BC12" → column 54, counted from 0. */
  const columnOf = (ref) => {
    let n = 0;
    for (const letter of /^[A-Z]+/.exec(ref)?.[0] ?? "A") n = n * 26 + letter.charCodeAt(0) - 64;
    return n - 1;
  };
  const letters = (column) => {
    let name = "";
    for (let n = column + 1; n > 0; n = Math.floor((n - 1) / 26)) {
      name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
    }
    return name;
  };

  /** The formats Excel has by number alone. */
  const BUILT_IN = {
    1: "0",
    2: "0.00",
    3: "#,##0",
    4: "#,##0.00",
    9: "0%",
    10: "0.00%",
    11: "0.00E+00",
    14: "d mmm yyyy",
    15: "d-mmm-yy",
    16: "d-mmm",
    17: "mmm-yy",
    18: "h:mm AM/PM",
    19: "h:mm:ss AM/PM",
    20: "h:mm",
    21: "h:mm:ss",
    22: "d mmm yyyy h:mm",
    37: "#,##0;(#,##0)",
    38: "#,##0;(#,##0)",
    39: "#,##0.00;(#,##0.00)",
    40: "#,##0.00;(#,##0.00)",
    45: "mm:ss",
    46: "[h]:mm:ss",
    47: "mm:ss",
    49: "@",
  };
  const plain = (value) => String(Number(value.toPrecision(11)));
  const two = (n) => String(n).padStart(2, "0");

  function asDate(value, format, is1904) {
    // Excel counts days from the end of 1899, and thinks 1900 had a 29 February.
    const days = is1904 ? value + 1462 : value < 60 ? value + 1 : value;
    const at = new Date(Math.round((days - 25569) * 86_400) * 1000);
    if (Number.isNaN(at.getTime())) return plain(value);
    const name = (what) => (width) =>
      at.toLocaleDateString("en-GB", { timeZone: "UTC", [what]: width });
    const month = name("month");
    const weekday = name("weekday");
    const hours = at.getUTCHours();
    const isHalf = /AM\/PM|A\/P/i.test(format);
    const hour = isHalf ? hours % 12 || 12 : hours;
    let isTime = false;
    const parts = format.match(/"[^"]*"|\\.|\[h+\]|AM\/PM|A\/P|y+|m+|d+|h+|s+(?:\.0+)?|./gi) ?? [];
    return parts
      .map((part, i) => {
        const key = part.toLowerCase();
        if (part.startsWith('"')) return part.slice(1, -1);
        if (part.startsWith("\\")) return part.slice(1);
        if (/^\[h+\]$/.test(key)) {
          isTime = true;
          return String(Math.floor(value * 24 + 1e-6));
        }
        if (key === "am/pm" || key === "a/p") return hours < 12 ? "AM" : "PM";
        if (/^y/.test(key)) {
          return key.length > 2 ? String(at.getUTCFullYear()) : two(at.getUTCFullYear() % 100);
        }
        if (/^d/.test(key)) {
          isTime = false;
          if (key.length > 2) return weekday(key.length === 3 ? "short" : "long");
          return key.length === 2 ? two(at.getUTCDate()) : String(at.getUTCDate());
        }
        if (/^h/.test(key)) {
          isTime = true;
          return key.length > 1 ? two(hour) : String(hour);
        }
        if (/^s/.test(key)) return two(at.getUTCSeconds());
        if (/^m/.test(key)) {
          // The same letter for minutes and months: minutes come after hours, or before seconds.
          const next = parts.slice(i + 1).find((other) => /^[ymdhs]/i.test(other));
          if (key.length < 3 && (isTime || /^s/i.test(next ?? ""))) {
            isTime = false;
            return key.length === 2 ? two(at.getUTCMinutes()) : String(at.getUTCMinutes());
          }
          if (key.length > 2) return month(key.length === 3 ? "short" : "long");
          return key.length === 2 ? two(at.getUTCMonth() + 1) : String(at.getUTCMonth() + 1);
        }
        return part;
      })
      .join("")
      .trim();
  }

  /** A number the way its cell shows it. Close to Excel, not every trick of it. */
  function asShown(value, format, is1904) {
    if (format === undefined || /^general$/i.test(format) || format === "@") return plain(value);
    const sections = format.split(";");
    const isBelow = value < 0 && sections[1] !== undefined && sections[1] !== "";
    let section = isBelow ? sections[1] : value === 0 && sections[2] ? sections[2] : sections[0];
    const bare = section.replace(/"[^"]*"|\\./g, "");
    if (/\[h+\]|[ymdhs]/i.test(bare.replace(/\[(?!h+\])[^\]]*\]|general/gi, ""))) {
      return asDate(value, section.replace(/\[(?!h+\])[^\]]*\]/gi, ""), is1904);
    }
    // [$GH₵-409] is a currency; any other bracket is a colour, a language or a rule.
    section = section
      .replace(/\[\$([^\]-]*)[^\]]*\]/g, '"$1"')
      .replace(/\[[^\]]*\]/g, "")
      .replace(/[_*]./g, "");
    const said = [];
    const mask = section.replace(/"([^"]*)"|\\(.)/g, (_, quoted, single) => {
      said.push(quoted ?? single);
      return "\u0001";
    });
    const digits = /[#0?][#0?,]*(?:\.[#0?]*)?,*(?:E[+-]0+)?/i.exec(mask);
    let next = 0;
    const back = (text) => text.replaceAll("\u0001", () => said[next++]);
    if (digits === null) return back(mask).trim();
    let amount = isBelow || value < 0 ? -value : value;
    if (mask.includes("%")) amount *= 100;
    const [whole, rest = ""] = digits[0].replace(/,+$/, "").split(".");
    // Commas at the end leave out thousands.
    amount /= 1000 ** (/,+$/.exec(digits[0])?.[0].length ?? 0);
    const text = /E/i.test(digits[0])
      ? amount.toExponential(rest.replace(/[^0#?].*$/, "").length).toUpperCase()
      : amount.toLocaleString("en-US", {
          useGrouping: whole.includes(","),
          minimumIntegerDigits: Math.max(1, whole.replace(/[^0]/g, "").length),
          minimumFractionDigits: rest.replace(/[^0]/g, "").length,
          maximumFractionDigits: rest.length,
        });
    const before = back(mask.slice(0, digits.index));
    const after = back(mask.slice(digits.index + digits[0].length));
    return `${value < 0 && !isBelow ? "-" : ""}${before}${text}${after}`.trim();
  }

  async function showExcel(data) {
    document.body.className = "excel";
    const zip = await JSZip.loadAsync(data);
    const read = async (path) => {
      const text = await zip.file(path)?.async("string");
      return text === undefined ? null : new DOMParser().parseFromString(text, "application/xml");
    };
    const book = await read("xl/workbook.xml");
    const links = await read("xl/_rels/workbook.xml.rels");
    if (book === null || links === null) throw new Error("Not a workbook");
    const is1904 = isOn(one(book, "workbookPr")?.getAttribute("date1904"));
    // Words are kept once, together. How a word is said (rPh) isn't part of it.
    const strings = await read("xl/sharedStrings.xml");
    const wordsOf = (from) =>
      all(from, "t")
        .filter((t) => t.parentNode.localName !== "rPh")
        .map((t) => t.textContent)
        .join("");
    const words = strings === null ? [] : all(strings, "si").map(wordsOf);
    const styles = await read("xl/styles.xml");
    const formats = { ...BUILT_IN };
    let looks = [];
    if (styles !== null) {
      for (const own of all(styles, "numFmt")) {
        formats[own.getAttribute("numFmtId")] = own.getAttribute("formatCode");
      }
      const fonts = one(styles, "fonts");
      const isBold = (fonts === undefined ? [] : all(fonts, "font")).map((font) => {
        const bold = one(font, "b");
        return bold !== undefined && !/^(0|false)$/.test(bold.getAttribute("val") ?? "1");
      });
      const cells = one(styles, "cellXfs");
      looks = (cells === undefined ? [] : all(cells, "xf")).map((xf) => ({
        format: formats[xf.getAttribute("numFmtId")],
        isBold: isBold[Number(xf.getAttribute("fontId"))] === true,
        side: one(xf, "alignment")?.getAttribute("horizontal") ?? "",
      }));
    }
    const paths = new Map(
      all(links, "Relationship").map((link) => {
        const target = link.getAttribute("Target");
        return [link.getAttribute("Id"), target.startsWith("/") ? target.slice(1) : `xl/${target}`];
      })
    );
    const sheets = all(book, "sheet")
      .filter((sheet) => (sheet.getAttribute("state") ?? "visible") === "visible")
      .map((sheet) => ({
        name: sheet.getAttribute("name"),
        path: paths.get([...sheet.attributes].find((a) => a.localName === "id")?.value),
      }))
      // A chart on a page of its own has no cells.
      .filter(({ path }) => /worksheets\//.test(path ?? ""));

    const cellText = (cell, look) => {
      const type = cell.getAttribute("t");
      if (type === "inlineStr") return wordsOf(cell);
      const value = one(cell, "v")?.textContent;
      if (value === undefined || value === "") return "";
      if (type === "s") return words[Number(value)] ?? "";
      if (type === "b") return value === "1" ? "TRUE" : "FALSE";
      if (type === "str" || type === "e") return value;
      if (type === "d") return value.replace("T", " ");
      const number = Number(value);
      return Number.isNaN(number) ? value : asShown(number, look?.format, is1904);
    };

    async function draw({ path }) {
      const sheet = await read(path);
      if (sheet === null) throw new Error("No sheet");
      const hidden = new Set();
      for (const col of all(sheet, "col")) {
        if (!isOn(col.getAttribute("hidden"))) continue;
        const last = Math.min(Number(col.getAttribute("max")), MOST_COLUMNS);
        for (let n = Number(col.getAttribute("min")); n <= last; n++) hidden.add(n - 1);
      }
      const rows = [];
      let width = 0;
      let isCut = false;
      let at = 0;
      for (const row of all(sheet, "row")) {
        at = Number(row.getAttribute("r") ?? at + 1);
        if (at > MOST_ROWS) {
          isCut = true;
          break;
        }
        if (isOn(row.getAttribute("hidden"))) continue;
        const cells = [];
        let column = -1;
        for (const cell of all(row, "c")) {
          const ref = cell.getAttribute("r");
          column = ref === null ? column + 1 : columnOf(ref);
          if (column >= MOST_COLUMNS) {
            isCut = true;
            break;
          }
          const look = looks[Number(cell.getAttribute("s") ?? 0)];
          const text = cellText(cell, look);
          if (text === "") continue;
          const isNumber = [null, "n"].includes(cell.getAttribute("t"));
          cells[column] = { text, look, isNumber };
          width = Math.max(width, column + 1);
        }
        if (cells.length > 0) rows.push({ at, cells });
      }
      const columns = [...Array(width).keys()].filter((column) => !hidden.has(column));
      const table = document.createElement("table");
      const put = (row, tag, text) => {
        const cell = document.createElement(tag);
        cell.textContent = text;
        row.append(cell);
        return cell;
      };
      const head = table.createTHead().insertRow();
      put(head, "th", "");
      for (const column of columns) put(head, "th", letters(column)).scope = "col";
      const body = table.createTBody();
      for (const { at: number, cells } of rows) {
        const row = body.insertRow();
        put(row, "th", String(number)).scope = "row";
        for (const column of columns) {
          const cell = cells[column];
          const made = put(row, "td", cell?.text ?? "");
          if (cell === undefined) continue;
          if (cell.look?.isBold) made.style.fontWeight = "700";
          const side = cell.look?.side;
          if (["left", "center", "right"].includes(side)) made.style.textAlign = side;
          else if (cell.isNumber) made.style.textAlign = "right";
        }
      }
      box.replaceChildren(table);
      if (rows.length === 0 || isCut) {
        const note = document.createElement("p");
        note.textContent =
          rows.length === 0
            ? "This sheet is empty."
            : `Only the first ${MOST_ROWS} rows and ${MOST_COLUMNS} columns show here.`;
        if (rows.length === 0) box.replaceChildren(note);
        else box.append(note);
      }
      window.scrollTo(0, 0);
    }

    if (sheets.length === 0) throw new Error("No sheets");
    if (sheets.length > 1) {
      const tabs = document.getElementById("tabs");
      const buttons = sheets.map((sheet) => {
        const button = document.createElement("button");
        button.textContent = sheet.name;
        button.onclick = () => pick(sheet, button).catch(() => say("failed"));
        return button;
      });
      const pick = async (sheet, button) => {
        for (const other of buttons) other.setAttribute("aria-pressed", String(other === button));
        await draw(sheet);
      };
      tabs.append(...buttons);
      await pick(sheets[0], buttons[0]);
    } else await draw(sheets[0]);
  }

  window.add = (piece) => void pieces.push(piece);
  window.show = async (kind) => {
    try {
      const text = atob(pieces.join(""));
      pieces.length = 0;
      const data = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) data[i] = text.charCodeAt(i);
      // Not a zip but Microsoft's older container: what a password turns either into.
      if (data[0] === 0xd0 && data[1] === 0xcf) return say("locked");
      await (kind === "word" ? showWord(data) : showExcel(data));
      say("shown");
    } catch {
      say("failed");
    }
  };
  say("ready");
})();
