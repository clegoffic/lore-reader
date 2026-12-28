import hljs from "./lib/highlight.js/core.js";
import c from "./lib/highlight.js/languages/c.js";
import dts from "./lib/highlight.js/languages/dts.js";
import makefile from "./lib/highlight.js/languages/makefile.js";
import yaml from "./lib/highlight.js/languages/yaml.js";

const KERNEL_TYPES = ["bool", "u8", "u16", "u32", "u64", "s8", "s16", "s32", "s64"].concat(
  ["16", "32", "64"].flatMap((bits) => [`__le${bits}`, `__be${bits}`]),
);

function kernelC(api) {
  const language = c(api);
  language.keywords.type.push(...KERNEL_TYPES);
  return language;
}

for (const [name, language] of Object.entries({ c: kernelC, dts, makefile, yaml })) {
  hljs.registerLanguage(name, language);
}

const LANGUAGES = [
  [/\.[ch]$/, "c"],
  [/\.dts[io]?$/, "dts"],
  [/\.ya?ml$/, "yaml"],
  [/(?:^|\/)(?:Makefile|Kbuild)[^/]*$/, "makefile"],
];

const ROLES = {
  keyword: "keyword",
  type: "keyword",
  attr: "keyword",
  string: "string",
  comment: "comment",
  meta: "directive",
};

function startsInComment(code) {
  const end = code.indexOf("*/");
  const start = code.indexOf("/*");
  return /^\s*\*(?:\s|$)/.test(code) || (end >= 0 && (start < 0 || end < start));
}

function highlightLines(lines, language) {
  const code = lines.join("\n");
  const opening = /^(?:c|dts)$/.test(language) && startsInComment(code) ? "/*" : "";
  const result = hljs.highlight(opening + code, { language, ignoreIllegals: true });
  const rows = [[]];
  let skip = opening.length;
  const visit = (node, role) => {
    for (const child of node.children) {
      if (typeof child !== "string") {
        const inner = ROLES[child.scope] ?? role;
        visit(child, role === "directive" && inner === "keyword" ? role : inner);
        continue;
      }
      const [first, ...rest] = child.slice(skip).split("\n");
      skip = Math.max(0, skip - child.length);
      rows.at(-1).push({ text: first, role });
      rows.push(...rest.map((text) => [{ text, role }]));
    }
  };
  visit(result._emitter.rootNode);
  return rows;
}

export function highlightHunk(lines, path) {
  const language = LANGUAGES.find(([pattern]) => pattern.test(path))?.[1];
  const isCode = (line) => /^(?:[ +-]|$)/.test(line);
  if (!language) return lines.map((line) => [{ text: isCode(line) ? line.slice(1) : line }]);
  const [before, after] = ["+", "-"].map((other) => {
    const side = lines.filter((line) => line[0] !== other && isCode(line));
    return highlightLines(side.map((line) => line.slice(1)), language).values();
  });
  return lines.map((line) => {
    if (!isCode(line)) return [{ text: line }];
    const old = line[0] === "+" ? undefined : before.next().value;
    return line[0] === "-" ? old : after.next().value;
  });
}
