import { webFile, library, localSnapshot } from "./web.ts";
import QRCode from "qrcode";
import { join } from "node:path";
import { copyFile } from "node:fs/promises";
import { client, root, privateDir } from "./client.ts";
import { archive } from "./files.ts";
import { snapshot } from "./snapshot.ts";
import { lockFile } from "../../../lib/file-lock.ts";

export const origin = "http://127.0.0.1:2537";
function message(e: unknown) {
  if (
    e instanceof Error &&
    [
      "已取消",
      "二维码已过期",
      "未找到国服原神角色",
      "角色详情不完整",
      "角色数量不完整",
      "请先登录",
      "请指定 UID",
      "暂无快照",
    ].includes(e.message)
  )
    return e.message;
  const err = e as { code?: string; retcode?: number };
  if (err?.code === "login-required" || [-100, 10001, 10103].includes(err?.retcode ?? 0))
    return "登录已失效，请重新扫码";
  if (err?.code === "transport") return "连接米游社失败，请检查网络";
  return (
    "操作失败，请检查登录状态和网络，或稍后重试" +
    (Number.isInteger(err?.retcode) ? "（接口码 " + err.retcode + "）" : "")
  );
}
function service(dir: string, api = client(dir)) {
  async function store(uid: string) {
    const roles = await api.roles();
    if (!roles.length) throw Error("请先登录");
    if (!uid && roles.length === 1) uid = roles[0]!.uid;
    if (!roles.some((r) => r.uid === uid)) throw Error("请指定 UID");
    return { uid, files: archive(dir, uid) };
  }
  async function run(uid: string, update: boolean) {
    const { uid: id, files } = await store(uid);
    if (update) await files.save(snapshot(await api.read(id)));
    const path = await files.current();
    if (!path) throw Error("暂无快照");
    return path;
  }
  return {
    api,
    run,
    async status() {
      return Promise.all(
        (await api.roles()).map(async (r) => {
          const path = await archive(dir, r.uid).current();
          const data = path ? await Bun.file(join(path, "account.json")).json() : null;
          return { ...r, updatedAt: data?.updatedAt, count: data?.account?.count };
        }),
      );
    },
  };
}
async function exclusive<T>(dir: string, fn: () => Promise<T>) {
  const db = await lockFile(join(dir, "operation.sqlite"), "原神本地工具", 0);
  try {
    return await fn();
  } finally {
    db.close();
  }
}
export function handler(dir: string, token: string, app = service(dir)) {
  let busy = "",
    note = "",
    image = "",
    abort: AbortController | undefined;
  const headers = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  };
  return async (req: Request) => {
    const url = new URL(req.url),
      route = url.pathname;
    if (req.headers.get("host") !== new URL(origin).host) return new Response(null, { status: 403 });
    if (req.method === "GET") {
      const response = await webFile(route);
      if (!response) return new Response(null, { status: 404 });
      for (const [k, v] of Object.entries(headers)) response.headers.set(k, v);
      if (route.startsWith("/img/") || route === "/font.woff")
        response.headers.set("Cache-Control", "private, max-age=86400");
      return response;
    }
    if (req.method !== "POST" || req.headers.get("origin") !== origin || req.headers.get("x-local-key") !== token)
      return new Response(null, { status: 403 });
    const json = (value: unknown, status = 200) => Response.json(value, { headers, status });
    const uid = url.searchParams.get("uid") ?? "";
    try {
      if (route === "/library") return json(await library(dir));
      if ((route === "/json" || route === "/xlsx") && url.searchParams.has("stamp")) {
        const ext = route === "/json" ? "json" : "xlsx";
        const file = await localSnapshot(dir, uid, url.searchParams.get("stamp")!, ext);
        if (!file) return json({ error: "未找到本地快照" }, 404);
        return new Response(file, { headers });
      }
      if (route === "/status") return json({ roles: await app.status(), note, busy, image });
      if (route === "/cancel") {
        abort?.abort();
        return json({});
      }
      if (route === "/xlsx" || route === "/json") {
        const ext = route.slice(1),
          path = await app.run(uid, false);
        return new Response(Bun.file(join(path, "account." + ext)), {
          headers: { ...headers, "Content-Disposition": "attachment; filename=account." + ext },
        });
      }
      if (busy) return json({ error: "正在处理，请稍候" }, 409);
      if (!["/login", "/logout", "/sync"].includes(route)) return json({}, 404);
      busy = route;
      note = "";
      image = "";
      const controller = (abort = new AbortController());
      void exclusive(dir, async () => {
        if (route === "/login") {
          note = "正在申请二维码";
          await app.api.login(
            controller.signal,
            async (link) => {
              image = await QRCode.toDataURL(link, { width: 288, margin: 4 });
              console.log("二维码已就绪");
              note = "请用米游社 App 扫码，并在手机上确认登录";
            },
            () => {
              image = "";
              note = "已扫码，请在手机上确认";
            },
          );
          note = "登录成功";
          console.log(note);
        } else if (route === "/logout") {
          await app.api.logout();
          note = "已退出登录并清除本机凭据";
        } else {
          note = "正在更新角色与装备";
          await app.run(uid, true);
          note = "更新完成，快照已保存";
        }
      })
        .catch((e) => {
          note = controller.signal.aborted ? "已取消" : message(e);
          console.log(note);
        })
        .finally(() => {
          busy = "";
          image = "";
          abort = undefined;
        });
      return json({});
    } catch (e) {
      return json({ error: message(e) }, 400);
    }
  };
}
async function main() {
  process.umask(0o077);
  await privateDir(root);
  const [cmd, uid = ""] = Bun.argv.slice(2);
  if (cmd === "web") {
    const token = crypto.randomUUID();
    const fetchLocal = handler(root, token);
    Bun.serve({
      hostname: "127.0.0.1",
      port: 2537,
      development: false,
      fetch: fetchLocal,
      error: () => new Response(null, { status: 500 }),
    });
    if (uid === "--login")
      await fetchLocal(
        new Request(origin + "/login", {
          method: "POST",
          headers: { host: new URL(origin).host, origin, "x-local-key": token },
        }),
      );
    const link = origin + "/#" + token;
    console.log("本机服务已启动，按 Ctrl+C 停止");
    if (process.platform === "darwin") {
      if (await Bun.spawn(["/usr/bin/open", link]).exited) throw Error("浏览器启动失败");
    } else console.log(link);
    return;
  }
  const app = service(root);
  if (cmd === "status") {
    console.log(await app.status());
    return;
  }
  await exclusive(root, async () => {
    if (cmd === "login") {
      await app.api.login(
        new AbortController().signal,
        async (url) => console.log(await QRCode.toString(url, { type: "terminal", small: true })),
        () => console.log("请在手机上确认登录"),
      );
      console.log("登录成功");
      return;
    }
    if (cmd === "logout") {
      await app.api.logout();
      console.log("已退出登录并清除本机凭据");
      return;
    }
    if (!["sync", "update", "export"].includes(cmd ?? "")) throw Error("参数无效");
    const path = await app.run(uid, cmd !== "export");
    if (cmd === "update") {
      console.log(path);
      return;
    }
    const dest = join(path, "../../exports", path.split("/").pop()!);
    await privateDir(dest);
    for (const name of ["account.json", "account.xlsx"]) await copyFile(join(path, name), join(dest, name));
    console.log(dest);
  });
}
if (import.meta.main)
  main().catch((e) => {
    console.error(message(e));
    process.exitCode = 1;
  });
