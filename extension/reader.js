import { parseThread } from "./thread.js";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

function messageElement({ author, date, texts }) {
  const element = document.getElementById("message").content.cloneNode(true);
  element.querySelector(".author").textContent = author;
  element.querySelector("time").textContent = dateFormat.format(date);
  element.querySelector(".body").textContent = texts.join("\n\n");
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
