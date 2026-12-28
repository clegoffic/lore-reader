import { splitBlocks } from "./blocks.js";
import { highlightHunk } from "./highlight.js";
import { parseThread } from "./thread.js";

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

function hunkElement({ header, lines }, path) {
  const rows = highlightHunk(lines, path);
  const element = fromTemplate("hunk");
  element.querySelector("summary").textContent = header;
  element.querySelector(".lines").append(
    ...lines.map((line, i) => {
      const row = document.createElement("div");
      row.className = LINE_CLASS[line[0]] ?? "";
      row.append(
        ...rows[i].map(({ text, role }) => {
          if (!role) return text;
          const token = document.createElement("span");
          token.className = role;
          token.textContent = text;
          return token;
        }),
      );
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

function blockElement(block) {
  if (block.type === "file") return fileElement(block);
  if (block.type === "separator") return document.createElement("hr");
  if (block.type === "quote") {
    const element = document.createElement("blockquote");
    element.append(...block.blocks.map(blockElement));
    return element;
  }
  const element = document.createElement(block.type === "code" ? "pre" : "p");
  element.className = block.type;
  element.textContent = block.text ?? block.lines.join("\n");
  return element;
}

function messageElement({ author, date, texts }) {
  const blocks = texts.flatMap((text) => splitBlocks(text.split("\n")));
  const element = fromTemplate("message");
  element.querySelector(".author").textContent = author;
  element.querySelector("time").textContent = dateFormat.format(date);
  element.querySelector(".body").append(...blocks.map(blockElement));
  return element;
}

const thread = new URLSearchParams(location.search).get("thread");
document.getElementById("lore").href = thread;

const { [thread]: mbox } = await browser.storage.local.get(thread);
const stream = new Blob([mbox]).stream().pipeThrough(new DecompressionStream("gzip"));
const messages = await parseThread(await new Response(stream).bytes());

document.title = messages[0].subject;
document.getElementById("subject").textContent = messages[0].subject;
document.getElementById("messages").append(...messages.map(messageElement));
