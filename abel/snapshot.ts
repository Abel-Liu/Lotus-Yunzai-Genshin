import { weaponReference } from "./weapon.ts";
import characters from "../../../resources/builtin/games/miao/meta-gs/character/data.json";
import { propertyLabels } from "../panel/model.ts";
import { propertyType2attrName } from "../panel/miao/property-mappings.ts";
import type { client } from "./client.ts";

type RecordData = Awaited<ReturnType<ReturnType<typeof client>["read"]>>;
type Scalar = number | string | null;
type Row = Record<string, unknown>;
const obj = (v: unknown): Row => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {});
const rows = (v: unknown) => (Array.isArray(v) ? v.map(obj) : []);
const value = (v: unknown): Scalar => (typeof v === "string" || typeof v === "number" ? v : null);
const keys: Record<number, string> = {
  ...propertyType2attrName,
  2000: "hp",
  2001: "atk",
  2002: "def",
  26: "heal",
  30: "phy",
  40: "pyro",
  41: "electro",
  42: "hydro",
  43: "dendro",
  44: "anemo",
  45: "geo",
  46: "cryo",
};
function property(p: Row) {
  const type = value(p.property_type);
  return {
    type,
    name: value(p.name ?? p.property_name) || propertyLabels[keys[Number(type)] ?? ""] || String(type ?? "未知"),
    final: value(p.final ?? p.value),
    base: value(p.base),
    plus: value(p.add ?? p.bonus),
    times: value(p.times),
  };
}
function avatar(row: Row) {
  const b = obj(row.base),
    id = Number(b.id),
    cons = value(b.actived_constellation_num);
  if (!Number.isSafeInteger(id) || id <= 0 || !Number(b.level)) throw Error("角色详情不完整");
  const meta = obj((characters as Record<string, unknown>)[id]);
  const skills = rows(row.skills).map((s) => {
    const key = value(obj(meta.talentId)[String(s.skill_id)]);
    const threshold = obj(meta.talentCons)[String(key)];
    const displayed = value(s.level);
    const bonus =
      typeof threshold === "number" && cons != null && displayed != null && ![10000005, 10000007].includes(id)
        ? threshold > 0 && Number(cons) >= threshold
          ? 3
          : 0
        : null;
    return {
      id: value(s.skill_id),
      name: value(s.name),
      type: value(s.skill_type),
      key,
      displayed,
      estimatedBonus: bonus,
      estimatedBase: bonus != null && Number(displayed) > bonus ? Number(displayed) - bonus : null,
    };
  });
  const properties = Object.entries(row).flatMap(([group, list]) =>
    group.endsWith("_properties") ? rows(list).map((p) => ({ group, ...property(p) })) : [],
  );
  const w = obj(row.weapon);
  const weapon = w.name
    ? {
        reference: weaponReference(w),
        id: value(w.id),
        name: value(w.name),
        type: value(w.type_name ?? w.type),
        star: value(w.rarity),
        level: value(w.level),
        promote: value(w.promote_level ?? w.promote),
        refine: value(w.affix_level ?? w.affix),
        main: property(obj(w.main_property)),
        sub: property(obj(w.sub_property)),
        effect: value(w.affix_desc ?? w.desc),
      }
    : null;
  const artifacts = rows(row.relics).map((r) => ({
    id: value(r.id),
    slot: value(r.pos),
    name: value(r.name),
    set: value(obj(r.set).name),
    star: value(r.rarity),
    level: value(r.level),
    main: property(obj(r.main_property)),
    subs: rows(r.sub_property_list).map(property),
  }));
  const sets: Record<string, number> = Object.create(null);
  for (const a of artifacts) if (a.set) sets[a.set] = (sets[a.set] ?? 0) + 1;
  return {
    id,
    name: value(b.name ?? meta.name),
    level: value(b.level),
    element: value(b.element ?? meta.elem),
    star: value(b.rarity ?? meta.star),
    promote: value(b.promote_level),
    friendship: value(b.fetter),
    cons,
    skills,
    properties,
    weapon,
    artifacts,
    sets,
    constellations: rows(row.constellations).map((c) => ({
      id: value(c.id),
      name: value(c.name),
      active: typeof c.is_actived === "boolean" ? c.is_actived : null,
    })),
    costumes: rows(row.costumes).map((c) => ({ id: value(c.id), name: value(c.name) })),
  };
}
export function snapshot({ overview, avatars, role }: RecordData) {
  const stats = obj(overview.stats),
    list = avatars.map(avatar);
  if (
    !list.length ||
    new Set(list.map((a) => a.id)).size !== list.length ||
    Number(stats.avatar_number) > list.length
  )
    throw Error("角色数量不完整");
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    source: "米游社国服本次查询",
    account: {
      uid: role.uid,
      nickname: role.nickname,
      region: role.region,
      level: role.level ?? null,
      worldLevel: value(obj(overview.role).world_level ?? overview.world_level),
      activeDays: value(stats.active_day_number),
      achievements: value(stats.achievement_number),
      abyss: value(stats.spiral_abyss),
      reportedCount: value(stats.avatar_number),
      count: list.length,
    },
    characters: list,
  };
}
export type Snapshot = ReturnType<typeof snapshot>;
type Cell = Scalar | undefined;
export function tables(data: Snapshot) {
  const account = data.account;
  const sheets: Record<string, Cell[][]> = {
    账号概览: [
      ["字段", "值"],
      ["采集时间", data.updatedAt],
      ["来源", data.source],
      ["UID", account.uid],
      ["昵称", account.nickname],
      ["服务器", account.region],
      ["冒险等级", account.level],
      ["世界等级", account.worldLevel],
      ["活跃天数", account.activeDays],
      ["成就", account.achievements],
      ["深境螺旋", account.abyss],
      ["角色数", account.count],
      ["接口总数", account.reportedCount],
    ],
    角色总览: [
      [
        "角色",
        "ID",
        "元素",
        "星级",
        "等级",
        "突破",
        "命座",
        "好感",
        "武器",
        "生命",
        "攻击",
        "防御",
        "精通",
        "暴击率",
        "暴击伤害",
        "充能效率",
      ],
    ],
    角色属性: [["角色", "属性", "最终值", "基础值", "加成", "属性编号", "接口分组"]],
    命座与天赋: [["角色", "命座", "天赋", "类别", "显示等级", "基础等级（推算）", "命座加成（推算）", "技能编号"]],
    武器明细: [
      [
        "角色",
        "武器",
        "ID",
        "类型",
        "星级",
        "等级",
        "突破",
        "精炼",
        "主属性",
        "数值",
        "副属性",
        "数值",
        "说明",
        "资料·基础攻击",
        "资料·副属性",
        "资料·副属性值",
        "资料·精炼特效",
      ],
    ],
    圣遗物明细: [
      [
        "角色",
        "部位",
        "名称",
        "套装",
        "星级",
        "等级",
        "主属性",
        "数值",
        "副词条1",
        "副词条2",
        "副词条3",
        "副词条4",
        "ID",
      ],
    ],
    圣遗物词条: [["角色", "部位", "名称", "主副", "属性", "数值", "接口次数", "属性编号"]],
    套装统计: [["角色", "套装", "佩戴件数"]],
    数据完整性: [["角色", "武器", "圣遗物件数", "天赋记录数", "属性记录数", "说明"]],
  };
  for (const a of data.characters) {
    const w = a.weapon;
    sheets.角色总览!.push([
      a.name,
      a.id,
      a.element,
      a.star,
      a.level,
      a.promote,
      a.cons,
      a.friendship,
      w?.name,
      ...[2000, 2001, 2002, 28, 20, 22, 23].map((t) => a.properties.find((p) => Number(p.type) === t)?.final),
    ]);
    for (const p of a.properties)
      sheets.角色属性!.push([a.name, p.name, p.final, p.base, p.plus, p.type, p.group]);
    for (const s of a.skills)
      sheets.命座与天赋!.push([
        a.name,
        a.cons,
        s.name,
        s.key,
        s.displayed,
        s.estimatedBase,
        s.estimatedBonus,
        s.id,
      ]);
    if (w)
      sheets.武器明细!.push([
        a.name,
        w.name,
        w.id,
        w.type,
        w.star,
        w.level,
        w.promote,
        w.refine,
        w.main.name,
        w.main.final,
        w.sub.name,
        w.sub.final,
        w.effect,
        w.reference?.attack,
        w.reference?.bonus,
        w.reference?.bonusValue,
        w.reference?.effect,
      ]);
    for (const r of a.artifacts) {
      sheets.圣遗物明细!.push([
        a.name,
        r.slot,
        r.name,
        r.set,
        r.star,
        r.level,
        r.main.name,
        r.main.final,
        ...[0, 1, 2, 3].map((i) => (r.subs[i] ? r.subs[i].name + " " + (r.subs[i].final ?? "未知") : null)),
        r.id,
      ]);
      for (const p of [r.main, ...r.subs])
        sheets.圣遗物词条!.push([
          a.name,
          r.slot,
          r.name,
          p === r.main ? "主" : "副",
          p.name,
          p.final,
          p.times,
          p.type,
        ]);
    }
    for (const [set, n] of Object.entries(a.sets)) sheets.套装统计!.push([a.name, set, n]);
    sheets.数据完整性!.push([
      a.name,
      w?.name,
      a.artifacts.length,
      a.skills.length,
      a.properties.length,
      [
        !w && "无武器记录",
        a.artifacts.length < 5 && "圣遗物不足五件",
        !a.properties.length && "无面板属性",
        !a.skills.length && "无天赋记录",
      ]
        .filter(Boolean)
        .join("、") || "已返回各类记录",
    ]);
  }
  return sheets;
}
