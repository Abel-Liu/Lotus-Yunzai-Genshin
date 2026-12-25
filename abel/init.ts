import { mkdir, realpath, symlink } from "node:fs/promises";
import { resolve } from "node:path";

if (Bun.version !== "1.4.4") throw Error("需要 Bun 1.4.4");
const root = resolve(import.meta.dir, "../../..");
const install = Bun.spawn(
  ["npm", "ci", "--prefix", import.meta.dir, "--ignore-scripts", "--no-audit", "--no-fund"],
  { stdout: "inherit", stderr: "inherit" },
);
if (await install.exited) process.exit(1);
// Resolve the two local workspace imports without bootstrapping the bot.
const scope = resolve(root, "node_modules/@lotus-yunzai");
await mkdir(scope, { recursive: true });
for (const name of ["account", "http"]) {
  const dest = resolve(scope, name),
    source = resolve(root, "packages", name);
  try {
    await symlink(source, dest, "dir");
  } catch (e) {
    if ((await realpath(dest)) !== (await realpath(source))) throw e;
  }
}
console.log("原神本地工具已初始化");
