import { ADDRESS, firstWords, splitBlocks } from "./blocks.js";
import { highlightHunk } from "./highlight.js";
import { parseThread, quotedPath } from "./thread.js";

const LORE_HOSTS = ["lore.kernel.org", "patch.msgid.link", "msgid.link"];
const LINE_CLASS = { "+": "add", "-": "del" };

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

function fromTemplate(id) {
  return document.getElementById(id).content.firstElementChild.cloneNode(true);
}

function tokenNodes(tokens) {
  return tokens.map(({ text, role }) => {
    if (!role) return text;
    const element = document.createElement("span");
    element.className = role;
    element.textContent = text;
    return element;
  });
}

function hunkElement({ header, lines }, path) {
  const rows = highlightHunk(lines, path);
  const element = fromTemplate("hunk");
  element.querySelector("summary").textContent = header;
  element.querySelector(".lines").append(
    ...lines.map((line, i) => {
      const row = document.createElement("div");
      row.className = LINE_CLASS[line[0]] ?? "";
      row.append(...tokenNodes(rows[i]));
      return row;
    }),
  );
  return element;
}

function fileElement({ path, hunks }) {
  const element = fromTemplate("file");
  const signs = hunks.flatMap(({ lines }) => lines.map((line) => line[0]));
  element.querySelector(".path").textContent = path;
  element.querySelector(".added").textContent = `+${signs.filter((sign) => sign === "+").length}`;
  element.querySelector(".removed").textContent = `−${signs.filter((sign) => sign === "-").length}`;
  element.append(...hunks.map((hunk) => hunkElement(hunk, path)));
  return element;
}

function quotedCodeElement(lines, message) {
  const element = document.createElement("pre");
  element.className = "code quoted";
  const rows = highlightHunk(lines, quotedPath(lines, message));
  lines.forEach((line, i) => {
    const sign = /^[ +-]/.test(line) ? line[0] : "";
    element.append(sign, ...tokenNodes(rows[i]), "\n");
  });
  return element;
}

function linkElement(address) {
  const element = document.createElement("a");
  element.href = address;
  element.textContent = address;
  if (LORE_HOSTS.includes(element.hostname)) {
    element.hash = element.hash.replace(/^#?/, "lore-reader:");
  }
  return element;
}

function trailerNodes(value) {
  const [, hash, title] = value.match(/^([0-9a-f]{8,40}) (.*)$/) ?? [];
  if (hash) {
    const element = document.createElement("code");
    element.textContent = hash.slice(0, 12);
    return [element, ` ${title}`];
  }
  const [, address, rest] = value.match(/^(https?:\/\/\S+)(.*)$/) ?? [];
  if (address) {
    const element = linkElement(address);
    element.textContent = address.replace(/^https?:\/\//, "");
    return [element, rest];
  }
  return [value.replace(/^"?([^"<]+?)"? <\S+@\S+>/, "$1")];
}

function trailersElement(trailers) {
  const list = document.createElement("dl");
  trailers.forEach(({ key, value }, i) => {
    if (key !== trailers[i - 1]?.key) {
      const term = document.createElement("dt");
      term.textContent = key;
      list.append(term);
    }
    const detail = document.createElement("dd");
    detail.append(...trailerNodes(value));
    list.append(detail);
  });
  return list;
}

function toolsElement(lines) {
  const element = fromTemplate("tools");
  const [key, value] = lines[0].split(": ");
  element.querySelector("summary").textContent =
    key === "base-commit" ? `base ${value.slice(0, 12)}` : key;
  element.querySelector("pre").textContent = lines.join("\n");
  return element;
}

function blockElement(block, message) {
  if (block.type === "trailers") return trailersElement(block.trailers);
  if (block.type === "tools") return toolsElement(block.lines);
  if (block.type === "file") return fileElement(block);
  if (block.type === "separator") return document.createElement("hr");
  if (block.type === "quote") {
    const element = document.createElement("blockquote");
    element.append(
      ...block.blocks.map((inner) =>
        inner.type === "code"
          ? quotedCodeElement(inner.lines, message)
          : blockElement(inner, message),
      ),
    );
    return element;
  }
  const element = document.createElement(block.type === "code" ? "pre" : "p");
  element.className = block.type;
  const parts = (block.text ?? block.lines.join("\n")).split(ADDRESS);
  element.append(...parts.map((part, i) => (i % 2 ? linkElement(part) : part)));
  return element;
}

function linkTo({ id }) {
  return `#${encodeURIComponent(id)}`;
}

function planRow(message) {
  const row = fromTemplate("plan-row");
  const { author, date, subject, blocks, depth } = message;
  row.href = linkTo(message);
  row.style.setProperty("--depth", Math.min(depth, 6));
  row.querySelector(".author").textContent = author;
  row.querySelector("time").textContent = dateFormat.format(date);
  row.querySelector(".gist").textContent = /^re:/i.test(subject) ? firstWords(blocks) : subject;
  return row;
}

function messageElement(message) {
  const { id, author, date, parent, blocks } = message;
  const element = fromTemplate("message");
  element.id = id;
  element.querySelector(".author").textContent = author;
  element.querySelector("time").textContent = dateFormat.format(date);
  const link = element.querySelector(".parent");
  if (parent) {
    link.href = linkTo(parent);
    link.textContent = `↳ ${parent.author}, ${dateFormat.format(parent.date)}`;
  } else {
    link.remove();
  }
  element.querySelector(".body").append(...blocks.map((block) => blockElement(block, message)));
  return element;
}

const thread = new URLSearchParams(location.search).get("thread");
document.getElementById("lore").href = thread;

const { [thread]: mbox } = await browser.storage.local.get(thread);
if (!mbox) {
  location.replace(`${thread}#lore-reader:${location.hash.slice(1)}`);
  await new Promise(() => {});
}
const stream = new Blob([mbox]).stream().pipeThrough(new DecompressionStream("gzip"));
const messages = await parseThread(await new Response(stream).bytes());
for (const message of messages) {
  message.blocks = message.texts.flatMap((text) => splitBlocks(text.split("\n")));
}

document.title = messages[0].subject;
document.getElementById("subject").textContent = messages[0].subject;
const elements = messages.map(messageElement);
document.getElementById("messages").append(...elements);

const plan = document.getElementById("plan");
const rows = messages.map(planRow);
plan.append(...rows);

const previous = document.getElementById("previous");
const next = document.getElementById("next");
const wide = matchMedia("(min-width: 1180px)");
let current;

function showPosition() {
  const top = document.querySelector(".message > summary").offsetHeight;
  const shown = Math.max(
    0,
    elements.findLastIndex((element) => element.getBoundingClientRect().top <= top),
  );
  if (shown === current) return;
  current = shown;
  rows.forEach((row, i) => row.toggleAttribute("aria-current", i === current));
  if (wide.matches) rows[current].scrollIntoView({ block: "nearest" });
  document.getElementById("position").textContent = `${current + 1}/${messages.length}`;
  previous.disabled = current === 0;
  next.disabled = current === messages.length - 1;
}

function show(element) {
  element.open = true;
  element.scrollIntoView();
}

function showLinked() {
  const element = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (element) show(element);
}

document.getElementById("open-plan").addEventListener("click", () => {
  plan.showModal();
  rows[current].scrollIntoView({ block: "center" });
});
plan.addEventListener("click", ({ target }) => {
  if (target.closest("a")) plan.close();
});
wide.addEventListener("change", () => plan.close());
previous.addEventListener("click", () => show(elements[current - 1]));
next.addEventListener("click", () => show(elements[current + 1]));
addEventListener("keydown", ({ key, target, ctrlKey, altKey, metaKey }) => {
  if (ctrlKey || altKey || metaKey || plan.open || target.closest("select")) return;
  if (key === "j") next.click();
  if (key === "k") previous.click();
  if (key === "p") elements[current].querySelector(".parent")?.click();
  if (key === "o") {
    elements[current].open = !elements[current].open;
    elements[current].scrollIntoView();
  }
});
addEventListener("scroll", showPosition, { passive: true });
addEventListener("hashchange", showLinked);
addEventListener("click", ({ target }) => {
  if (target.closest('a[href^="#"]')?.hash === location.hash) showLinked();
});

showPosition();
showLinked();
