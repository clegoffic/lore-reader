import { decodeUtf8OrWindows1252 } from "./lib/postal-mime/decode-strings.js";
import PostalMime from "./lib/postal-mime/postal-mime.js";
import { htmlToText } from "./lib/postal-mime/text-format.js";

function splitMbox(bytes) {
  // windows-1252 gives one character per byte, so text and byte offsets match.
  const text = new TextDecoder("windows-1252").decode(bytes);
  const separators = [...text.matchAll(/^From mboxrd@z .*\n/gm)];
  return separators.map(({ 0: line, index }, i) => {
    const start = index + line.length;
    const end = separators[i + 1]?.index ?? bytes.length;
    const parts = [];
    let from = start;
    for (const escape of text.slice(start, end).matchAll(/^>(?=>*From )/gm)) {
      parts.push(bytes.subarray(from, start + escape.index));
      from = start + escape.index + 1;
    }
    parts.push(bytes.subarray(from, end));
    return new Blob(parts);
  });
}

function sentDate({ date, headers }) {
  const received = headers.find(({ key }) => key === "received")?.value.split(";").at(-1);
  const dates = [date, received].map((value) => new Date(value));
  return dates.find((value) => !Number.isNaN(value.getTime())) ?? new Date(0);
}

function attachmentText({ filename, mimeType, content }) {
  const isPatch = /^text\/x-(?:patch|diff)$/.test(mimeType) || /\.(?:patch|diff)$/.test(filename);
  if (!isPatch && mimeType.includes("/")) return `[Attachment: ${filename || mimeType}]`;
  return decodeUtf8OrWindows1252(new Uint8Array(content)).replaceAll("\r\n", "\n");
}

async function parseMessage(mail) {
  let email;
  try {
    email = await PostalMime.parse(mail);
  } catch {
    const text = await mail.text();
    const messageId = text.match(/^message-id:\s*(<[^<>\s]+>)/im)?.[1];
    email = { messageId, headers: [], attachments: [], text };
  }
  const { messageId, inReplyTo, references, from, subject, text, html, attachments } = email;
  const ancestors = `${references ?? ""} ${inReplyTo ?? ""}`.match(/<[^<>\s]+>/g) ?? [];
  return {
    id: messageId ?? crypto.randomUUID(),
    ancestors,
    author: from?.name || from?.address || "?",
    date: sentDate(email),
    subject: subject ?? "",
    texts: [
      text ?? (html ? htmlToText(html) : ""),
      ...attachments.filter(({ mimeType }) => !mimeType.endsWith("signature")).map(attachmentText),
    ],
  };
}

function descendsFrom(message, ancestor) {
  for (let m = message; m; m = m.parent) if (m === ancestor) return true;
  return false;
}

function orderByReplies(messages) {
  const byId = new Map(messages.map((message) => [message.id, message]));
  const byDate = [...byId.values()].sort((a, b) => a.date - b.date);
  for (const message of byDate) {
    message.parent = message.ancestors
      .map((id) => byId.get(id))
      .findLast((ancestor) => ancestor && !descendsFrom(ancestor, message));
  }
  const repliesTo = (parent, depth) =>
    byDate
      .filter((message) => message.parent === parent)
      .flatMap((message) => [Object.assign(message, { depth }), ...repliesTo(message, depth + 1)]);
  return repliesTo(undefined, 0);
}

export function quotedPath(lines, message) {
  const longest = lines.reduce((a, b) => (b.length > a.length ? b : a));
  for (let { parent } = message; parent; { parent } = parent) {
    const file = parent.blocks.find(
      ({ type, hunks }) =>
        type === "file" && hunks.some(({ header, lines }) => [header, ...lines].includes(longest)),
    );
    if (file) return file.path;
  }
}

export async function parseThread(mbox) {
  return orderByReplies(await Promise.all(splitMbox(mbox).map(parseMessage)));
}
