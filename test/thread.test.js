import assert from "node:assert/strict";
import { test } from "node:test";
import { parseThread, quotedPath } from "../extension/thread.js";

const latin1 = (text) => Uint8Array.from(text, (c) => c.charCodeAt(0));

test("reads each message with its own character set", async () => {
  const messages = await parseThread(
    latin1(`From mboxrd@z Thu Jan  1 00:00:00 1970
From: =?utf-8?q?Ma=C3=ABlle?= <m@example.org>
Date: Tue, 22 Dec 2026 09:12:00 +0100
Subject: [PATCH] one
Content-Type: text/plain; charset=utf-8
Content-Transfer-Encoding: quoted-printable

caf=C3=A9

From mboxrd@z Thu Jan  1 00:00:00 1970
From: t@example.org
Date: Tue, 22 Dec 2026 14:40:00 +0100
Subject: Re: [PATCH] one
Content-Type: text/plain; charset=iso-8859-1
Content-Transfer-Encoding: 8bit

caf\xe9
`),
  );
  assert.deepEqual(
    messages.map(({ author, date, subject, texts }) => [
      author,
      date.toISOString(),
      subject,
      texts[0].trim(),
    ]),
    [
      ["Maëlle", "2026-12-22T08:12:00.000Z", "[PATCH] one", "café"],
      ["t@example.org", "2026-12-22T13:40:00.000Z", "Re: [PATCH] one", "café"],
    ],
  );
});

test("removes one level of mboxrd escape", async () => {
  const [{ texts }] = await parseThread(
    latin1(`From mboxrd@z Thu Jan  1 00:00:00 1970
From: t@example.org

>From here
>>From there
> From a quote
`),
  );
  assert.equal(texts[0].trim(), "From here\n>From there\n> From a quote");
});

test("orders the messages by date", async () => {
  const mail = (subject, time) => `From mboxrd@z Thu Jan  1 00:00:00 1970
Date: Tue, 22 Dec 2026 ${time} +0100
Subject: ${subject}

`;
  const messages = await parseThread(
    latin1(mail("[PATCH 1/1]", "09:12:01") + mail("[PATCH 0/1]", "09:12:00")),
  );
  assert.deepEqual(
    messages.map(({ subject }) => subject),
    ["[PATCH 0/1]", "[PATCH 1/1]"],
  );
});

test("puts each reply under its parent", async () => {
  const mail = (id, time, ancestors) => `From mboxrd@z Thu Jan  1 00:00:00 1970
Message-ID: <${id}>
Date: Tue, 22 Dec 2026 ${time} +0100
References: ${ancestors.map((name) => `<${name}>`).join(" ")}

`;
  const messages = await parseThread(
    latin1(
      [
        mail("root", "09:00:00", []),
        mail("first", "10:00:00", ["root"]),
        mail("second", "11:00:00", ["root"]),
        mail("second", "11:00:00", ["root"]),
        mail("answer", "12:00:00", ["root", "first"]),
        mail("orphan", "13:00:00", ["root", "first", "missing"]),
        mail("loop-a", "14:00:00", ["loop-b"]),
        mail("loop-b", "15:00:00", ["loop-a"]),
      ].join(""),
    ),
  );
  assert.deepEqual(
    messages.map(({ id, depth }) => [id, depth]),
    [
      ["<root>", 0],
      ["<first>", 1],
      ["<answer>", 2],
      ["<orphan>", 2],
      ["<second>", 1],
      ["<loop-b>", 0],
      ["<loop-a>", 1],
    ],
  );
});

test("finds the file of a quoted line in the messages above", () => {
  const file = (path, line) => ({ type: "file", path, hunks: [{ header: "@@", lines: [line] }] });
  const patch = { blocks: [file("a.c", "+\tint a;"), file("b.c", "+\tint b;")] };
  const reply = { blocks: [], parent: { blocks: [], parent: patch } };
  assert.equal(quotedPath(["+", "+\tint b;"], reply), "b.c");
  assert.equal(quotedPath(["+\tint c;"], reply), undefined);
});

test("uses the date of reception when the date is unreadable", async () => {
  const [{ date }] = await parseThread(
    latin1(`From mboxrd@z Thu Jan  1 00:00:00 1970
Received: from a.example.org by b.example.org; Tue, 22 Dec 2026 09:12:00 +0100
Date: garbage

`),
  );
  assert.equal(date.toISOString(), "2026-12-22T08:12:00.000Z");
});

test("shows an attached patch and names the other attachments", async () => {
  const [{ texts }] = await parseThread(
    latin1(`From mboxrd@z Thu Jan  1 00:00:00 1970
Content-Type: multipart/mixed; boundary=b

--b
Content-Type: text/plain

See below.
--b
Content-Type: text/x-patch
Content-Disposition: attachment; filename=fix.patch

--- a/a.c Ma\xeblle\r
+
--b
Content-Type: image/png
Content-Disposition: attachment; filename=plot.png

--b
Content-Type: application/pgp-signature; name=signature.asc

--b--
`),
  );
  assert.deepEqual(
    texts.map((text) => text.trim()),
    ["See below.", "--- a/a.c Maëlle\n+", "[Attachment: plot.png]"],
  );
});

test("reads a mail that only has HTML", async () => {
  const [{ texts }] = await parseThread(
    latin1(`From mboxrd@z Thu Jan  1 00:00:00 1970
Content-Type: text/html

<p>Hello</p>
`),
  );
  assert.equal(texts[0].trim(), "Hello");
});

test("reads a mail whose type is incomplete", async () => {
  const [{ texts }] = await parseThread(
    latin1("From mboxrd@z Thu Jan  1 00:00:00 1970\nContent-Type: text\n\nHello\n"),
  );
  assert.equal(texts.join("").trim(), "Hello");
});

test("shows the source of a mail that the parser refuses", async () => {
  const mail = `From mboxrd@z Thu Jan  1 00:00:00 1970
Message-ID: <a@example.org>
Content-Type: multipart/mixed; boundary=b

${"--b\n\n".repeat(10001)}--b--
`;
  const [{ id, texts }] = await parseThread(latin1(mail));
  assert.equal(id, "<a@example.org>");
  assert.match(texts[0], /^Message-ID/);
});
