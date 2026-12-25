import { mkdir, chmod, rm, lstat } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { createProfileStore } from "../../../packages/account/index.ts";
import {
  createPassportQr,
  createCredentialExchange,
  createHoyoClient,
  createProfileHoyoClient,
  type HoyoTransport,
} from "../../../packages/hoyo-client/index.ts";

export const root = resolve(import.meta.dir, "../../../data/genshin-personal");
export async function privateDir(path: string) {
  await mkdir(path, { recursive: true, mode: 0o700 });
  if (!(await lstat(path)).isDirectory()) throw Error("目录无效");
  await chmod(path, 0o700);
}
const allowed = new Set(
  ["passport-api", "api-takumi", "api-takumi-record", "public-data-api", "hk4e-api"].map((n) => n + ".mihoyo.com"),
);
export const direct: HoyoTransport = async (url, init) => {
  if (url.protocol !== "https:" || url.port || !allowed.has(url.hostname)) throw Error("地址未授权");
  const options = { ...init, redirect: "error", proxy: false } as const;
  return fetch(url, options);
};

export function client(dir = root, transport = direct) {
  const path = resolve(dir, "credentials");
  // This numeric slot is private to the local store. No messaging identity is used.
  const slotId = "1";
  const profiles = createProfileStore(path);
  const qr = createPassportQr(transport);
  const signed = createProfileHoyoClient(profiles, transport);
  async function roles() {
    if (!(await Bun.file(resolve(path, "1.yaml")).exists())) return [];
    const { catalog } = await profiles.roleCatalog(slotId, 1, { ownedOnly: true });
    return catalog.gs
      .filter((r) => r.gameBiz === "hk4e_cn")
      .map(({ uid, nickname, region, level }) => ({ uid, nickname, region, level }));
  }
  return {
    roles,
    async logout() {
      await rm(resolve(path, "1.yaml"), { force: true });
    },
    async login(signal: AbortSignal, show: (url: string) => Promise<void>, scanned: () => void) {
      await privateDir(path);
      const slot = await profiles.openLoginSlot(slotId);
      const session = await qr.create(slot.device, { signal });
      const expires = Math.min(Date.now() + 300000, session.expiresAt ?? Infinity);
      await show(session.url);
      while (Date.now() < expires) {
        await wait(5000, undefined, { signal });
        if (Date.now() >= expires) break;
        const result = await qr.poll(session, { signal });
        if (result.status === "expired" || Date.now() >= expires) break;
        if (result.status === "cancelled") throw Error("已取消");
        if (result.status === "scanned") scanned();
        if (result.status !== "confirmed") continue;
        const { stuid, stoken, mid = "" } = result.credentials;
        const context = {
          qq: slotId,
          profileId: 1,
          revision: slot.revision ?? "",
          device: slot.device,
          account: { stuid, ltuid: stuid, stoken, mid, cookie: "", stokenCookie: "", ltoken: "" },
        };
        const credentials = await createCredentialExchange(transport)(context, {
          signal,
          verifyProfile: () => profiles.verifyLoginSlot(slot),
        });
        const gs = await createHoyoClient(transport).fetchCheckinRoles(
          { ...context, account: { ...context.account, cookie: credentials.cookie } },
          "gs",
          signal,
        );
        if (!gs.length) throw Error("未找到国服原神角色");
        await profiles.saveLogin(
          slot,
          { stuid, stoken, mid, credentials, roles: { gs, sr: [], zzz: [] } },
          signal,
        );
        return;
      }
      throw Error("二维码已过期");
    },
    async read(uid: string) {
      if (!(await roles()).some((r) => r.uid === uid)) throw Error("请先登录");
      const source = await profiles.requestContext(slotId, 1, "gs", uid);
      if (source.role.uid !== uid || source.international) throw Error("角色不匹配");
      const { overview, avatars } = await signed.fetchGenshinPersonalRecord(source, {
        includeRoster: true,
        signal: AbortSignal.timeout(120000),
      });
      return { overview, avatars, role: source.role };
    },
  };
}
