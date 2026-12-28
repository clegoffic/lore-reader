const HUNK = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/;
const FILE_HEADER =
  /^(?:index|old mode|new mode|deleted file|new file|(?:dis)?similarity index|rename|copy|Binary files|---|\+\+\+) /;
const LIST_ITEM = /^(?:[-*+•]|\d+[.)]|\[\d+\]) /;
const INDENTED_ITEM = /^\s+(?:[-•]|\d+[.)]) /;
export const ADDRESS = /(https?:\/\/(?:[^\s<>"()]|\([^\s<>"()]*\))*(?:\([^\s<>"()]*\)|[^\s<>"'.,;:!?()\]}]))/;
const CODE_LINE = /^(?:\+(?!\w)|@@ |diff --git |-[\t ]{2,}|-\t|\[ *\d+\.\d+\] )/;
const TRAILER = /^([A-Z][\w-]*): (\S.*)$/;
const COMMIT_TRAILER = /^(?:[A-Z][\w-]*-by|Fixes|Link|Closes|Cc): \S/i;
const ROBOT_ERROR = /^>> (?:\S+:\d+:|ERROR: |[\w.-]+: error: )/;
const MAX_QUOTE_DEPTH = 20;
const TOOL_LINE = /^(?:base-commit|change-id|prerequisite-[\w-]+): \S/;

function takeHunk(lines, start) {
  const [, before = 1, after = 1] = lines[start].match(HUNK);
  let old = Number(before);
  let fresh = Number(after);
  let end = start + 1;
  while (end < lines.length && (old > 0 || fresh > 0 || lines[end].startsWith("\\"))) {
    const sign = lines[end][0];
    if (sign && !" +-\\".includes(sign)) break;
    if (sign !== "+" && sign !== "\\") old--;
    if (sign !== "-" && sign !== "\\") fresh--;
    end++;
  }
  return { header: lines[start], lines: lines.slice(start + 1, end), end };
}

function takeFile(lines, start) {
  const header = [];
  let end = start;
  while (end < lines.length && (end === start || FILE_HEADER.test(lines[end]))) {
    header.push(lines[end++]);
  }
  const hunks = [];
  while (end < lines.length && HUNK.test(lines[end])) {
    const hunk = takeHunk(lines, end);
    hunks.push(hunk);
    end = hunk.end;
  }
  const names = header
    .filter((line) => /^(?:---|\+\+\+) /.test(line))
    .map((line) => line.slice(4).split("\t")[0])
    .filter((name) => name !== "/dev/null");
  const path = (names.at(-1) ?? header[0].split(" ").at(-1)).replace(/^[ab]\//, "");
  return { type: "file", path, hunks, end };
}

function startsQuote(line) {
  return line.startsWith(">") && !ROBOT_ERROR.test(line);
}

function startsFile(lines, i) {
  return (
    lines[i].startsWith("diff --git ") ||
    (lines[i].startsWith("--- ") && lines[i + 1]?.startsWith("+++ "))
  );
}

function isTrailers(lines) {
  return (
    lines.every((line) => TRAILER.test(line)) && lines.some((line) => COMMIT_TRAILER.test(line))
  );
}

function isRemovedCode(lines) {
  return (
    lines.every((line) => /^-(?:\S|$)/.test(line)) &&
    lines.some((line) => /^-(?:[#{}]|.*[;{}(),]$)/.test(line))
  );
}

function isCode(lines, quoted) {
  if (lines.some((line) => CODE_LINE.test(line) || ROBOT_ERROR.test(line))) return true;
  if (quoted && lines.some((line) => line.startsWith("+"))) return true;
  if (quoted && isRemovedCode(lines)) return true;
  const item = lines.findIndex(
    (line, i) => LIST_ITEM.test(line) || ((i > 0 || !quoted) && INDENTED_ITEM.test(line)),
  );
  const body = lines.map((line, i) => (item >= 0 && i >= item ? line.trimStart() : line));
  return body.some((line) => /^\s|\t|\S {3,}\S/.test(line));
}

function reflow(lines) {
  const wrapped = lines.filter((line) => !/https?:\/\//.test(line));
  const longest = Math.max(0, ...wrapped.map((line) => line.length));
  const wrapWidth = longest < 45 ? Infinity : longest * 0.8;
  return lines.reduce((text, line, i) => {
    const words = line.trim();
    const fits = lines[i - 1].length + 1 + words.split(" ")[0].length <= wrapWidth;
    const breaks = fits || LIST_ITEM.test(words) || TRAILER.test(line);
    return text + (breaks ? "\n" : " ") + words;
  });
}

export function firstWords(blocks) {
  const own = blocks.filter(
    ({ type, text }, i) =>
      type === "prose" && !(text.endsWith(":") && blocks[i + 1]?.type === "quote"),
  );
  const lines = own.flatMap(({ text }) => text.split("\n"));
  const greeting = /^(?:hi|hello|hey|dear)\b.{0,40}$/i;
  return (
    lines.find((line) => /\p{L}/u.test(line) && !greeting.test(line)) ??
    blocks.find(({ type }) => type === "trailers")?.trailers[0].key ??
    ""
  );
}

export function splitBlocks(lines, depth = 0) {
  const quoted = depth > 0;
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const start = i;
    if (lines[i].trim() === "") {
      i++;
    } else if (lines[i] === "-- " && !quoted) {
      do i++;
      while (i < lines.length && !startsQuote(lines[i]) && !startsFile(lines, i));
      blocks.push({ type: "signature", text: lines.slice(start + 1, i).join("\n").trim() });
    } else if (startsQuote(lines[i]) && depth < MAX_QUOTE_DEPTH) {
      while (i < lines.length && startsQuote(lines[i])) i++;
      const inner = lines.slice(start, i).map((line) => line.replace(/^> ?/, ""));
      blocks.push({ type: "quote", blocks: splitBlocks(inner, depth + 1) });
    } else if (!quoted && startsFile(lines, i)) {
      const file = takeFile(lines, i);
      blocks.push(file);
      i = file.end;
    } else if (lines[i] === "---") {
      blocks.push({ type: "separator" });
      i++;
    } else {
      do i++;
      while (i < lines.length && !endsParagraph(lines, i, quoted));
      const paragraph = lines.slice(start, i);
      if (paragraph.every((line) => TOOL_LINE.test(line))) {
        blocks.push({ type: "tools", lines: paragraph });
      } else if (isTrailers(paragraph)) {
        const trailers = paragraph.map((line) => {
          const [, key, value] = line.match(TRAILER);
          return { key, value };
        });
        blocks.push({ type: "trailers", trailers });
      } else if (!isCode(paragraph, quoted)) {
        blocks.push({ type: "prose", text: reflow(paragraph) });
      } else if (blocks.at(-1)?.type === "code") {
        const code = blocks.at(-1);
        code.lines = lines.slice(code.start, i);
      } else {
        blocks.push({ type: "code", start, lines: paragraph });
      }
    }
  }
  return blocks;
}

function endsParagraph(lines, i, quoted) {
  return (
    lines[i].trim() === "" ||
    startsQuote(lines[i]) ||
    lines[i] === "---" ||
    (COMMIT_TRAILER.test(lines[i]) && !TRAILER.test(lines[i - 1])) ||
    (!quoted && (lines[i] === "-- " || startsFile(lines, i)))
  );
}
