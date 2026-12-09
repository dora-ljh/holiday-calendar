import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    base: { type: "string", default: "/" },
    outDir: { type: "string", default: "dist" },
  },
});
const root = fileURLToPath(new URL("..", import.meta.url));
const output = resolve(root, values.outDir);
const base = values.base;

if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(base)) {
  throw new Error("--base 必须是以斜杠开头和结尾的站内路径");
}
if (output === resolve(root)) {
  throw new Error("--outDir 不能指向源码根目录");
}

const html = await readFile(join(root, "index.html"), "utf8");
const entry = base === "/" ? html : html.replace("<head>", `<head>\n  <base href="${base}">`);
await mkdir(output, { recursive: true });
await cp(join(root, "assets"), join(output, "assets"), { recursive: true });
await writeFile(join(output, "index.html"), entry);
