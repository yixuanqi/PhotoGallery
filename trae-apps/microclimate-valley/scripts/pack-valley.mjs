// Keep the hand-painted engine in source order. The Kit inserts the single page entry.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { transform } from "esbuild";

const web = fileURLToPath(new URL("../web/", import.meta.url));
const read = file => readFile(resolve(web, file), "utf8");
const template = await read("valley/index.html");
const script = /<script\s+src="(src\/\w+\.js)"\s*><\/script>/g;
const names = Array.from(template.matchAll(script), m => m[1]);
if (names.length !== 24 || new Set(names).size !== 24 || names.includes("src/traeBridge.js")) {
  throw Error("Unexpected v1.9.8 engine entry points. Review script order before packaging.");
}
const [baseStyle, hostStyle, ...sources] = await Promise.all([
  read("valley/styles/main.css"), read("hosted.css"), ...names.map(name => read("valley/" + name))
]);
const [css, js] = await Promise.all([
  transform(baseStyle + "\n" + hostStyle, {loader:"css", minify:true}),
  transform("export function mountScene(){\n" + sources.join("\n;\n") + "\n}", {
    loader:"js", format:"esm", minify:true, target:"es2020", legalComments:"none"
  })
]);
const html = template.replace(script, "")
  .replace(/<link\s+rel="stylesheet"\s+href="styles\/main\.css"\s*\/?>/, () => "<style>" + css.code + "</style>")
  .replace(/<!--(?! TRAE_PAGE_ENTRY -->)[\s\S]*?-->/g, "")
  .replace(/^[ \t]+/gm, "").replace(/(\r?\n)+/g, "\n");
if (html.split("<!-- TRAE_PAGE_ENTRY -->").length !== 2 || /<script|<link\s+rel="stylesheet"/i.test(html)
    || /localStorage|sessionStorage/.test(js.code)) {
  throw Error("A single Kit entry and a memory-only engine are required.");
}
await Promise.all([writeFile(resolve(web, "index.html"), html), writeFile(resolve(web, "scene.js"), js.code)]);
console.log("[valley] " + names.length + " engine modules, " + Buffer.byteLength(js.code + html) + " bytes");
