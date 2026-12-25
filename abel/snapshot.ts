import { weaponReference } from "./weapon.ts";
import characters from "../../../resources/builtin/games/miao/meta-gs/character/data.json";

import type { client } from "./client.ts";

type RecordData = Awaited<ReturnType<ReturnType<typeof client>["read"]>>;
type Scalar = number | string | null;
type Row = Record<string, unknown>;
const obj = (v: unknown): Row => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {});
const rows = (v: unknown) => (Array.isArray(v) ? v.map(obj) : []);
const value = (v: unknown): Scalar => (typeof v === "string" || typeof v === "number" ? v : null);
// Chinese labels verified against the character/detail property_map.
const propertyNames: Record<number, string> = {
  1: "基础生命值",
  2: "生命值",
  3: "生命值",
  4: "基础攻击力",
  5: "攻击力",
  6: "攻击力",
  7: "基础防御力",
  8: "防御力",
  9: "防御力",
  20: "暴击率",
  22: "暴击伤害",
  23: "元素充能效率",
  26: "治疗加成",
  27: "受治疗加成",
  28: "元素精通",
  29: "物理抗性",
  30: "物理伤害加成",
  80: "冷却缩减",
  81: "护盾强效",
  2000: "生命值上限",
  2001: "攻击力",
  2002: "防御力",
  999999: "体力上限",
};
for (const [i, element] of [..."火雷水草风岩冰"].entries()) {
  propertyNames[40 + i] = element + "元素伤害加成";
  propertyNames[50 + i] = element + "元素抗性";
}
const groups: Record<string, string> = {
  base_properties: "基础属性",
  extra_properties: "进阶属性",
  element_properties: "元素属性",
  selected_properties: "常用属性",
};
const skillNames: Record<string, string> = { a: "普通攻击", e: "元素战技", q: "元素爆发" };
function property(p: Row) {
  const type = value(p.property_type);
  return {
    type,
    name: value(p.name ?? p.property_name) || propertyNames[Number(type)] || "未知",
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
  const constellations = rows(row.constellations);
  const skills = rows(row.skills).map((s) => {
    const displayed = value(s.level);
    const sprint = String(s.desc ?? "").includes("替代冲刺") || Number(s.skill_id) === 10413;
    const traveler = [10000005, 10000007, 20000000].includes(id);
    const matches = constellations.filter((c) => {
      const effect = String(c.effect ?? "");
      return (
        /技能等级提高3级/.test(effect) &&
        (effect.includes("{LINK#S" + s.skill_id + "}") ||
          (typeof s.name === "string" && !!s.name && effect.includes(s.name)))
      );
    });
    const effect = String(matches[0]?.effect ?? "");
    const key = sprint
      ? null
      : traveler
        ? effect.includes("元素爆发")
          ? "q"
          : effect.includes("元素战技")
            ? "e"
            : String(s.desc ?? "").includes("普通攻击</color>") && s.skill_type === 1
              ? "a"
              : value(obj(meta.talentId)[String(s.skill_id)])
        : value(obj(meta.talentId)[String(s.skill_id)]);
    const active = matches.filter((c) => c.is_actived === true);
    const threshold = obj(meta.talentCons)[String(key)];
    const fromEffect = matches.length > 0 && matches.every((c) => typeof c.is_actived === "boolean");
    const bonus = fromEffect
      ? active.length * 3
      : sprint || (traveler && key === "a")
        ? 0
        : !traveler && typeof threshold === "number" && cons != null && displayed != null
          ? threshold > 0 && Number(cons) >= threshold
            ? 3
            : 0
          : null;
    const passive = (id === 10000033 && key === "a") || (id === 10000114 && key === "e") ? 1 : 0;
    const base = bonus == null ? null : Number(displayed) - bonus - passive;
    const category = sprint
      ? "替代冲刺"
      : (skillNames[String(key)] ??
        (s.skill_type === 2 ? "固有天赋" : s.skill_type === 3 ? "特殊天赋" : "其他技能"));
    return {
      id: value(s.skill_id),
      name: value(s.name),
      type: value(s.skill_type),
      key,
      displayed,
      estimatedBonus: bonus,
      estimatedBase: base != null && base >= 1 && base <= 10 ? base : null,
      category,
      passiveBonus: passive,
      activated: active.map((c) => String(c.pos) + "命·" + c.name),
      basis: fromEffect
        ? "米游社命座效果"
        : sprint
          ? "替代冲刺"
          : traveler && key === "a"
            ? "普通攻击无命座加成"
            : bonus != null
              ? "角色资料"
              : "未推算",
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
        "普攻·显示",
        "战技·显示",
        "爆发·显示",
        "普攻·基础（推算）",
        "战技·基础（推算）",
        "爆发·基础（推算）",
      ],
    ],
    角色属性: [["角色", "属性", "最终值", "基础值", "加成", "属性编号", "接口分组"]],
    命座与天赋: [
      [
        "角色",
        "命座",
        "天赋",
        "类别",
        "显示等级",
        "基础等级（推算）",
        "命座等级加成",
        "技能编号",
        "已激活的加成命座",
        "被动等级加成",
        "核对依据",
      ],
    ],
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
        "资料来源",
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
    const trio = ["a", "e", "q"].map((key) => a.skills.find((s) => s.key === key));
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
      ...trio.map((s) => s?.displayed),
      ...trio.map((s) => s?.estimatedBase),
    ]);
    for (const p of a.properties)
      sheets.角色属性!.push([a.name, p.name, p.final, p.base, p.plus, p.type, groups[p.group] ?? p.group]);
    for (const s of a.skills)
      sheets.命座与天赋!.push([
        a.name,
        a.cons,
        s.name,
        s.category,
        s.displayed,
        s.estimatedBase ?? (s.type === 1 ? null : "—"),
        s.estimatedBonus ?? (s.type === 1 ? null : "—"),
        s.id,
        s.activated.join("、") || "—",
        s.passiveBonus,
        s.basis,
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
        w.star === 1 ? "无副属性" : w.sub.name,
        w.star === 1 ? "—" : w.sub.final,
        w.effect,
        w.reference?.attack,
        w.star === 1 ? "—" : w.reference?.bonus,
        w.star === 1 ? "—" : w.reference?.bonusValue,
        w.reference?.effect ?? (w.star === 1 ? "无精炼特效" : null),
        w.reference?.source,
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
