import assert from "node:assert/strict";
import { test } from "node:test";
import { ADDRESS, firstWords, splitBlocks } from "../extension/blocks.js";

const split = (text) => splitBlocks(text.split("\n"));

test("joins wrapped lines and keeps the short ones", () => {
  const [prose] = split(`This buffer goes straight to the SPI core, so it needs to be
DMA safe. Please move
it to the end.
Thanks,
Tomas`);
  assert.equal(
    prose.text,
    "This buffer goes straight to the SPI core, so it needs to be DMA safe. Please move\nit to the end.\nThanks,\nTomas",
  );
});

test("keeps list items on their own line", () => {
  const items = `- The first item of this list is long enough to fill the line
- the second one`;
  assert.deepEqual(split(items), [{ type: "prose", text: items }]);
});

test("ends a hunk by its line counts", () => {
  const [file, prose] = split(`diff --git a/a.c b/a.c
index 111..222 100644
--- a/a.c
+++ b/a.c
@@ -1,3 +1,3 @@ int f(void)
 int a;

-int b;
+int c;
- not a removed line`);
  assert.equal(file.path, "a.c");
  assert.deepEqual(file.hunks[0].lines, [" int a;", "", "-int b;", "+int c;"]);
  assert.deepEqual(prose, { type: "prose", text: "- not a removed line" });
});

test("names a deleted file by its old path", () => {
  const [file] = split(`diff --git a/old.c b/old.c
deleted file mode 100644
--- a/old.c
+++ /dev/null
@@ -1 +0,0 @@
-int a;`);
  assert.equal(file.path, "old.c");
});

test("shows a quoted patch as code of the quote", () => {
  const [quote] = split(`> > Nested words
> @@ -1,2 +1,2 @@
> +	int a;
>
> +	int b;`);
  assert.deepEqual(
    quote.blocks.map(({ type, lines }) => [type, lines]),
    [
      ["quote", undefined],
      ["code", ["@@ -1,2 +1,2 @@", "+\tint a;", "", "+\tint b;"]],
    ],
  );
});

test("sets the signature apart", () => {
  assert.deepEqual(split("Thanks\n\n-- \nJean"), [
    { type: "prose", text: "Thanks" },
    { type: "signature", text: "Jean" },
  ]);
});

test("finds the first words that a reply adds", () => {
  const reply = split(`On Tue, 22 Dec 2026, Maëlle Kervran wrote:
> +	int a;

Hi Maëlle,

...

This looks good.`);
  assert.equal(firstWords(reply), "This looks good.");
});

test("sets the trailers and the lines for tools apart", () => {
  assert.deepEqual(
    split(`Thanks!
Reviewed-by: Tomas <t@example.org>
Signed-off-by: Maëlle <m@example.org>

base-commit: 742bc5bf1c12
change-id: 20261224-topic`),
    [
      { type: "prose", text: "Thanks!" },
      {
        type: "trailers",
        trailers: [
          { key: "Reviewed-by", value: "Tomas <t@example.org>" },
          { key: "Signed-off-by", value: "Maëlle <m@example.org>" },
        ],
      },
      { type: "tools", lines: ["base-commit: 742bc5bf1c12", "change-id: 20261224-topic"] },
    ],
  );
});

test("keeps a note in the prose", () => {
  assert.deepEqual(split("Note: this is not a trailer"), [
    { type: "prose", text: "Note: this is not a trailer" },
  ]);
});

test("leaves the punctuation out of an address", () => {
  assert.deepEqual("See (https://example.org/a.html#b), or <http://example.org/>.".split(ADDRESS), [
    "See (",
    "https://example.org/a.html#b",
    "), or <",
    "http://example.org/",
    ">.",
  ]);
});

test("keeps the closing parenthesis that belongs to an address", () => {
  assert.equal("(https://example.org/C_(x))".split(ADDRESS)[1], "https://example.org/C_(x)");
});

test("reads an indented list as prose", () => {
  assert.deepEqual(
    split(`Changes in v2:
  - Rework the locking so that the probe function does not
    sleep
  - Fix the binding`),
    [
      {
        type: "prose",
        text: `Changes in v2:
- Rework the locking so that the probe function does not sleep
- Fix the binding`,
      },
    ],
  );
});

test("joins the lines around a long address", () => {
  const address = `https://example.org/${"a".repeat(90)}`;
  assert.deepEqual(
    split(`The device can be suspended while it sends a frame in
the middle of the transfer, as somebody reported in this thread
${address}`),
    [
      {
        type: "prose",
        text: `The device can be suspended while it sends a frame in the middle of the transfer, as somebody reported in this thread ${address}`,
      },
    ],
  );
});

test("keeps quoted removed lines as code", () => {
  const [{ blocks }] = split("> -static int probe(struct device *dev)\n> -{\n> -#define A 1");
  assert.deepEqual(
    blocks.map(({ type }) => type),
    ["code"],
  );
});

test("ends the signature at a quote", () => {
  assert.deepEqual(split("Thanks\n-- \nBruno\n\n> Hello"), [
    { type: "prose", text: "Thanks" },
    { type: "signature", text: "Bruno" },
    { type: "quote", blocks: [{ type: "prose", text: "Hello" }] },
  ]);
});

const types = (body) => split(body).map(({ type }) => type);

test("bounds the depth of the quotes", () => {
  assert.deepEqual(types(">".repeat(100000)), ["quote"]);
});

test("keeps the lines of a kernel log", () => {
  assert.deepEqual(types("[ 12.678901] usb 1-1: new device\n[ 12.678902] usb 1-1: error"), ["code"]);
});

test("ends a shortened hunk at the text that follows", () => {
  assert.deepEqual(types("--- a/a.c\n+++ b/a.c\n@@ -1,10 +1,11 @@\n+int a;\n\nThanks"), [
    "file",
    "prose",
  ]);
});

test("does not take the errors of the kernel test robot for quotes", () => {
  assert.deepEqual(types("   a.c: In function 'f':\n>> a.c:12:5: error: 'x' undeclared\n     12 | x"), [
    "code",
  ]);
});

test("reads a plus sign before a word as prose", () => {
  assert.deepEqual(types("+Cc Jeanne, who wrote this code"), ["prose"]);
  assert.equal(split("> +int a;")[0].blocks[0].type, "code");
});
