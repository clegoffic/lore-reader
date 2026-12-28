import { cpSync, rmSync } from "node:fs";

const FILES = {
  "postal-mime/LICENSE.txt": "postal-mime/LICENSE.txt",
  "postal-mime/dist/esm": "postal-mime",
};

const isShipped = (path) => !/\.(?:map|d\.ts)$/.test(path);

rmSync("extension/lib", { recursive: true, force: true });
for (const [from, to] of Object.entries(FILES)) {
  cpSync(`node_modules/${from}`, `extension/lib/${to}`, { recursive: true, filter: isShipped });
}
