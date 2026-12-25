import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { propertyLabels } from "../panel/model.ts";

const dir = join(import.meta.dir, "../../../resources/builtin/games/miao/meta-gs/weapon");
const bonusNames: Record<string, string> = {
  atkPct: "攻击力百分比",
  hpPct: "生命值百分比",
  defPct: "防御力百分比",
  recharge: "元素充能效率",
  phy: "物理伤害加成",
};
const kinds = ["bow", "catalyst", "claymore", "polearm", "sword"];
// Use exact catalog levels only. At a breakpoint the ascension stage matters.
export function weaponReference(w: Record<string, unknown>) {
  if (typeof w.name !== "string" || /[./\\\0]/.test(w.name)) return null;
  for (const kind of kinds) {
    const path = join(dir, kind, w.name, "data.json");
    if (!existsSync(path)) continue;
    const item = JSON.parse(readFileSync(path, "utf8"));
    if (item.name !== w.name || (w.id != null && Number(w.id) !== Number(item.id))) continue;
    const level = Number(w.level),
      stage = Number(w.promote_level ?? w.promote);
    const i = [20, 40, 50, 60, 70, 80].indexOf(level);
    const key = i < 0 ? String(level) : stage === i ? String(level) : stage === i + 1 ? level + "+" : "";
    const refine = Number(w.affix_level ?? w.affix);
    const affix = item.affixData;
    const text =
      typeof affix?.text === "string" && refine >= 1 && refine <= 5
        ? affix.text.replace(/\$\[(\d+)\]/g, (_: string, n: string) => affix.datas?.[n]?.[refine - 1] ?? "未知")
        : null;
    const main = w.main_property as { final?: string; value?: string } | undefined;
    const sub = w.sub_property as { final?: string; value?: string } | undefined;
    const catalogAttack = item.attr?.atk?.[key];
    const catalogBonus = item.attr?.bonusData?.[key];
    const fallback = catalogAttack == null && (main?.final ?? main?.value) != null;
    return {
      source: fallback ? "本地武器资料，等级属性取自米游社" : "本地武器资料",
      id: Number(item.id),
      kind,
      attack: catalogAttack ?? main?.final ?? main?.value ?? null,
      bonus: bonusNames[item.attr?.bonusKey] ?? propertyLabels[item.attr?.bonusKey] ?? null,
      bonusValue: catalogBonus ?? sub?.final ?? sub?.value ?? null,
      effect: text,
    };
  }
  return null;
}
