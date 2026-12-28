import { cpSync, rmSync } from "node:fs";

const LANGUAGES = ["c", "dts", "makefile", "yaml"];
const FILES = {
  "@highlightjs/cdn-assets/LICENSE": "highlight.js/LICENSE",
  "@highlightjs/cdn-assets/es/core.js": "highlight.js/core.js",
  ...Object.fromEntries(
    LANGUAGES.map((name) => [
      `highlight.js/es/languages/${name}.js`,
      `highlight.js/languages/${name}.js`,
    ]),
  ),
  "postal-mime/LICENSE.txt": "postal-mime/LICENSE.txt",
  "postal-mime/dist/esm": "postal-mime",
};

const isShipped = (path) => !/\.(?:map|d\.ts)$/.test(path);

rmSync("extension/lib", { recursive: true, force: true });
for (const [from, to] of Object.entries(FILES)) {
  cpSync(`node_modules/${from}`, `extension/lib/${to}`, { recursive: true, filter: isShipped });
}
