import assert from "node:assert/strict";
import { test } from "node:test";
import { highlightHunk } from "../extension/highlight.js";

const roles = (rows) =>
  rows.map((row) => row.filter(({ role }) => role).map(({ text, role }) => [text, role]));

test("colors the kernel types", () => {
  assert.deepEqual(roles(highlightHunk(["+\ts64 a;", "+\t__be16 b;"], "a.c")), [
    [["s64", "keyword"]],
    [["__be16", "keyword"]],
  ]);
});

test("colors a hunk that starts inside a comment", () => {
  assert.deepEqual(roles(highlightHunk([" the end */", " int a;"], "a.c")), [
    [["the end */", "comment"]],
    [["int", "keyword"]],
  ]);
});

test("keeps the comment of a removed line out of the new code", () => {
  assert.deepEqual(roles(highlightHunk(["-/* open", "- */", "+int a;"], "a.c")), [
    [["/* open", "comment"]],
    [[" */", "comment"]],
    [["int", "keyword"]],
  ]);
});
