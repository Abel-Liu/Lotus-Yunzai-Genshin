import { expect, test } from "bun:test";
import { mkdtemp, stat, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { archive, workbook } from "./files.ts";
import { snapshot } from "./snapshot.ts";
import { client, direct } from "./client.ts";
import { handler, origin } from "./main.ts";

const role = { uid: "100000001", gameBiz: "hk4e_cn", region: "cn_gf01", chosen: true, nickname: "=2+2" };
const row = {
  base: { id: 10000046, level: 90, actived_constellation_num: 3 },
  skills: [{ skill_id: 10462, level: 13 }],
  selected_properties: [{ property_type: 20, final: "72.3%" }],
  weapon: { name: "护摩之杖", level: 90, affix_level: 1 },
  relics: [
    {
      name: "测试<&",
      pos: 1,
      main_property: { property_type: 2, value: 4780 },
      sub_property_list: [{ property_type: 22, value: "21%" }],
    },
  ],
  cookie: "secret",
};
const data = snapshot({ role, avatars: [row], overview: {} });
test("只保留业务字段、标记推算等级、按文本写入昵称", () => {
  expect(data.characters[0]!.skills[0]).toMatchObject({ estimatedBonus: 3, estimatedBase: 10 });
  expect(JSON.stringify(data)).not.toContain("secret");
  const files = unzipSync(workbook(data));
  expect(strFromU8(files["xl/worksheets/sheet1.xml"]!)).toContain("<t>=2+2</t>");
  expect(strFromU8(files["xl/worksheets/sheet2.xml"]!)).toContain("72.3%");
  expect(() => snapshot({ role, avatars: [], overview: {} })).toThrow();
  expect(() => snapshot({ role, avatars: [row], overview: { stats: { avatar_number: 2 } } })).toThrow();
});
test("拒绝外域和跨站请求", async () => {
  await expect(direct(new URL("https://example.com"), {})).rejects.toThrow();
  const handle = handler(tmpdir(), "key");
  for (const [host, from, key] of [
    ["example.com", origin, "key"],
    ["127.0.0.1:2537", "https://example.com", "key"],
    ["127.0.0.1:2537", origin, "bad"],
  ] as const) {
    const r = await handle(
      new Request(origin + "/login", { method: "POST", headers: { host, origin: from, "x-local-key": key } }),
    );
    expect(r.status).toBe(403);
  }
});
test("模拟扫码、恢复、采集、下载和退出", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lotus-abel-"));
  try {
    const local = () =>
      client(dir, async (url, init) => {
        const ok = (data: unknown) => Response.json({ retcode: 0, data });
        switch (url.pathname.split("/").pop()) {
          case "createQRLogin":
            return ok({
              ticket: "fixture-ticket-login",
              url: "https://user.mihoyo.com/login-platform/mobile.html?tk=fixture-ticket-login",
            });
          case "queryQRLoginStatus":
            return ok({
              status: "Confirmed",
              user_info: { aid: "8003", mid: "fixture-mid" },
              tokens: [{ token_type: 1, token: "v2_fixture-stoken" }],
            });
          case "exchange":
            return ok({
              aid: "8003",
              token: { token: "v2_fixture-" + JSON.parse(String(init.body)).dst_token_type },
            });
          case "getUserGameRolesByCookie":
            return ok({ list: [{ game_uid: role.uid, game_biz: role.gameBiz, region: role.region }] });
          case "getFp":
            return ok({ code: 200, device_fp: "123456789abcd" });
          case "index":
            return ok({ stats: { avatar_number: 1 } });
          case "list":
            return ok({ list: [{ id: row.base.id }] });
          case "detail":
            return ok({ list: [row] });
          default:
            throw Error("unexpected");
        }
      });
    await local().login(
      new AbortController().signal,
      async () => {},
      () => {},
    );
    expect((await stat(join(dir, "credentials/1.yaml"))).mode & 0o777).toBe(0o600);
    expect((await local().roles())[0]?.uid).toBe(role.uid);
    const store = archive(dir, role.uid);
    await store.save(snapshot(await local().read(role.uid)));
    const path = await store.current();
    await expect(store.save({ ...data, account: { ...data.account, uid: "100000002" } })).rejects.toThrow();
    expect(await store.current()).toBe(path);
    const handle = handler(dir, "key");
    for (const route of ["status", "json", "xlsx"]) {
      const r = await handle(
        new Request(origin + "/" + route, {
          method: "POST",
          headers: { host: "127.0.0.1:2537", origin, "x-local-key": "key" },
        }),
      );
      expect(r.status).toBe(200);
      if (route !== "xlsx") expect(await r.text()).not.toContain("v2_fixture");
    }
    await local().logout();
    expect(await local().roles()).toEqual([]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 15000);

test("武器补充资料和接口值分开保存，缺失属性不填零", () => {
  const a = data.characters[0]!;
  expect(a.weapon?.reference?.attack).toBe(608.07);
  expect(a.weapon?.main.final).toBeNull();
  expect(a.artifacts[0]?.subs[0]?.final).toBe("21%");
  const missing = snapshot({ role, overview: {}, avatars: [{ base: { id: 10000005, level: 1 } }] }).characters[0]!;
  expect(missing.weapon).toBeNull();
  expect(missing.cons).toBeNull();
  expect(missing.properties).toEqual([]);
});
test("取消扫码时不创建凭据", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lotus-abel-cancel-"));
  try {
    const controller = new AbortController();
    const api = client(dir, async () =>
      Response.json({
        retcode: 0,
        data: {
          ticket: "fixture-ticket-login",
          url: "https://user.mihoyo.com/login-platform/mobile.html?tk=fixture-ticket-login",
        },
      }),
    );
    await expect(
      api.login(
        controller.signal,
        async () => controller.abort(),
        () => {},
      ),
    ).rejects.toThrow();
    expect(controller.signal.aborted).toBe(true);
    expect(await api.roles()).toEqual([]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("中文属性、字符串武器编号及冰旅行者命座", () => {
  const a = snapshot({
    role,
    overview: {},
    avatars: [
      {
        base: { id: 10000007, level: 90, actived_constellation_num: 6 },
        weapon: { id: 11425, name: "海渊终曲", level: 90, affix_level: 1, main_property: { property_type: 4 } },
        base_properties: [
          { property_type: 999999, final: "240" },
          { property_type: 51, final: "0%" },
        ],
        skills: [{ skill_id: 10127, name: "冰雾剑", level: 8, skill_type: 1 }],
        constellations: [
          {
            pos: 5,
            name: "测试",
            effect: "元素战技{LINK#S10127}冰雾剑{/LINK}的技能等级提高3级。",
            is_actived: true,
          },
        ],
      },
    ],
  }).characters[0]!;
  expect(a.weapon?.reference?.id).toBe(11425);
  expect(a.weapon?.main.name).toBe("基础攻击力");
  expect(a.properties.map((p) => p.name)).toEqual(["体力上限", "雷元素抗性"]);
  expect(a.skills[0]).toMatchObject({ key: "e", estimatedBase: 5, estimatedBonus: 3 });
});
test("未激活的加成不扣等级，替代冲刺独立展示", () => {
  const a = snapshot({
    role,
    overview: {},
    avatars: [
      {
        base: { id: 10000041, level: 80, actived_constellation_num: 3 },
        skills: [
          { skill_id: 10412, name: "水中幻愿", level: 3, skill_type: 1 },
          { skill_id: 10413, name: "虚实流动", skill_type: 1, level: 1 },
        ],
        constellations: [{ pos: 5, effect: "水中幻愿的技能等级提高3级。", is_actived: false }],
      },
    ],
  }).characters[0]!;
  expect(a.skills[0]).toMatchObject({ estimatedBase: 3, estimatedBonus: 0 });
  expect(a.skills[1]).toMatchObject({ category: "替代冲刺", key: null });
});

test("无凭据也可离线选择并导出本机快照，拒绝越界和未授权读取", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lotus-abel-web-"));
  try {
    const serve = handler(dir, "secret");
    const post = (path: string, key = "secret") =>
      serve(
        new Request(origin + "/" + path, {
          method: "POST",
          headers: { host: "127.0.0.1:2537", origin, "x-local-key": key },
        }),
      );
    const old = { ...data, updatedAt: "2025-01-01T01:00:00.000Z" };
    const files = archive(dir, role.uid);
    await files.save(old);
    await files.save(data);
    const list = await (await post("library")).json();
    expect(list[0].stamps).toHaveLength(2);
    const suffix = "?uid=" + role.uid + "&stamp=" + list[0].stamps[1];
    expect((await (await post("json" + suffix)).json()).updatedAt).toBe(old.updatedAt);
    expect((await post("xlsx" + suffix)).status).toBe(200);
    expect((await post("json" + suffix, "")).status).toBe(403);
    expect((await post("library", "bad")).status).toBe(403);
    expect((await post("json?uid=" + role.uid + "&stamp=..")).status).toBe(404);
    expect((await post("json" + suffix.replace(role.uid, "100000009"))).status).toBe(404);
    expect((await post("status")).status).toBe(200);
    expect((await (await post("status")).json()).roles).toEqual([]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("本地 Vue 模板、脚本、字体和素材可读取，禁止任意文件访问", async () => {
  const serve = handler(tmpdir(), "test");
  const get = (path: string) => serve(new Request(origin + path, { headers: { host: "127.0.0.1:2537" } }));
  for (const path of [
    "/",
    "/template.js",
    "/app.js",
    "/vue.js",
    "/style.css",
    "/font.woff",
    "/img/character/胡桃/face",
    "/img/weapon/护摩之杖",
    "/img/element/cryo",
  ]) {
    const res = await get(path);
    expect(res.status).toBe(200);
    expect((await res.bytes()).length).toBeGreaterThan(100);
  }
  expect((await get("/img/character/..%2F..%2Fcredentials/face")).status).toBe(404);
  expect((await get("/credentials/1.yaml")).status).toBe(404);
  expect((await get("/library")).status).toBe(404);
});
