import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { compileTemplate } from "vue/compiler-sfc";

const games = join(import.meta.dir, "../../../resources/builtin/games");
const meta = join(games, "miao/meta-gs");
const publicFiles: Record<string, string> = {
  "/": "index.html",
  "/app.js": "app.js",
  "/style.css": "style.css",
  "/vue.js": "node_modules/vue/dist/vue.runtime.esm-browser.prod.js",
};
let compiled: string | undefined;
export async function webFile(route: string) {
  if (route === "/template.js") {
    if (!compiled) {
      const result = compileTemplate({
        id: "abel",
        filename: "template.html",
        source: await readFile(join(import.meta.dir, "template.html"), "utf8"),
        transformAssetUrls: false,
      });
      if (result.errors.length) throw Error("模板编译失败");
      compiled = result.code.replaceAll('from "vue"', 'from "/vue.js"');
    }
    return new Response(compiled, { headers: { "Content-Type": "text/javascript" } });
  }
  if (Object.hasOwn(publicFiles, route)) return new Response(Bun.file(join(import.meta.dir, publicFiles[route]!)));
  if (route === "/font.woff") return new Response(Bun.file(join(games, "miao/common/font/HYWH-65W.woff")));
  if (!route.startsWith("/img/")) return;
  let path: string;
  try {
    path = decodeURIComponent(route.slice(5));
  } catch {
    return;
  }
  const parts = path.split("/");
  if (parts.some((s) => !s || s.length > 80 || /[.\\\x00-\x1f]/.test(s))) return;
  const [kind, name, part] = parts;
  if (!name) return;
  let file = "";
  if (kind === "element" && parts.length === 2) file = join(games, "genshin/img/element", name + ".png");
  if (kind === "character" && parts.length === 3 && ["splash", "card", "face", "gacha"].includes(part!))
    file = join(meta, "character", name, "imgs", part + ".webp");
  if (kind === "artifact" && parts.length === 3 && /^[1-5]$/.test(part!))
    file = join(meta, "artifact/imgs", name, part + ".webp");
  if (kind === "weapon" && parts.length === 2) {
    for (const type of ["bow", "polearm", "sword", "claymore", "catalyst"]) {
      const f = join(meta, "weapon", type, name, "icon.webp");
      if (await Bun.file(f).exists()) {
        file = f;
        break;
      }
    }
  }
  if (file && (await Bun.file(file).exists())) return new Response(Bun.file(file));
}
const stampPattern = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/;
async function dirs(path: string, pattern: RegExp) {
  try {
    return (await readdir(path, { withFileTypes: true }))
      .filter((e) => e.isDirectory() && pattern.test(e.name))
      .map((e) => e.name)
      .sort()
      .reverse();
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}
export async function library(dir: string) {
  const accounts = join(dir, "accounts");
  return Promise.all(
    (await dirs(accounts, /^[1-9]\d{8,9}$/)).map(async (uid) => {
      const stamps = await dirs(join(accounts, uid, "history"), stampPattern);
      return { uid, stamps };
    }),
  );
}
export async function localSnapshot(dir: string, uid: string, stamp: string, ext: "json" | "xlsx") {
  const account = (await library(dir)).find((a) => a.uid === uid);
  if (!account?.stamps.includes(stamp)) return;
  const path = join(dir, "accounts", uid, "history", stamp);
  const data = await Bun.file(join(path, "account.json")).json();
  if (data?.account?.uid !== uid || data.updatedAt?.replaceAll(":", "-") !== stamp) return;
  return Bun.file(join(path, "account." + ext));
}
