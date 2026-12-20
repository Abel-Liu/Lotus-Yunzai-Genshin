import {parseFilters,filterAndSortAvatars,resolveCharacterGender,REGION_OVERRIDE,resolveCharacterRoles,extractCharacterArtiMains} from './miao/character-filter.js';
import { usefulAttr } from './miao/character-artifact-rules.ts';
import {wifeCfg} from '../../../resources/builtin/games/miao/meta-gs/character/extra.js';
import { createTranslator as createTextTranslator } from "../../../packages/i18n/index.ts";
import messageCatalog from "../i18n/zh-CN.json";
const $t = createTextTranslator("genshin", messageCatalog.messages);
import { scorePanelArtifacts } from "./artifact-score.ts";
import { resolveGrowthMaterials } from "../grow/catalogue.ts";
import { talentRegions, talentSchedule } from "./miao/talent-schedule.ts";
import { object, text, whole, type PanelAvatar, type PanelSnapshot, type PanelStatisticsFilter, type TalentStatisticsSelection } from "./model.ts";
import { panelTalentLevels, travelerIds } from "./talent-levels.ts";
import { genshinWeaponTypes as types, type PanelTheme } from "./theme.ts";

function completeSets(avatar: PanelAvatar) {
  const counts = new Map<string, number>();
  for (const relic of Object.values(avatar.artis)) {
    if (relic.set) counts.set(relic.set, (counts.get(relic.set) ?? 0) + 1);
  }
  return [...counts].filter(([, count]) => count >= 2).map(([name]) => name);
}

export async function buildPanelStatistics(snapshot: PanelSnapshot, theme: PanelTheme, signal?: AbortSignal, includeRating = true,
  theaterRoster?: { readonly avatars: readonly PanelAvatar[]; readonly trials: readonly PanelAvatar[] }, filter?: PanelStatisticsFilter) {
  const weaponData = new Map<string, { type: string; star: number | undefined; abbr: string }>();
  const weapons = await Promise.all(types.map(type => theme.metadata?.("meta-gs", "weapon", type, "data.json")));
  for (const [index, catalog] of weapons.entries()) {
    for (const entry of Object.values(catalog ?? {})) {
      const meta = object(entry);
      const name = text(meta?.name);
      if (name) weaponData.set(name, { type: types[index]!, star: whole(meta?.star, 5), abbr: text(meta?.abbr) || name });
    }
  }
  const result = [];
  const selected = theaterRoster && new Set(theaterRoster.avatars.map(({ id }) => id));
  const trials = new Set(theaterRoster?.trials.filter(avatar => selected?.has(avatar.id)));
  const originals = Object.values(snapshot.avatars).filter(({ id }) => !selected || selected.has(id));
  for (const avatar of [...originals, ...trials]) {
    signal?.throwIfAborted();
    if (["change", "customize", "share"].includes(avatar._source)) continue;
    const meta = object(theme.characters[avatar.id]);
    const star = avatar.star || whole(meta?.star, 5);
    if (filter?.star && filter.star !== star) continue;
    if (filter?.elements.length && !filter.elements.includes(avatar.elem || text(meta?.elem))) continue;
    const talents = panelTalentLevels(avatar, meta);
    const equipped = avatar.weapon && weaponData.get(avatar.weapon.name);
    const weapon = avatar.weapon && {
      ...avatar.weapon, type: equipped?.type ?? text(meta?.weapon), star: equipped?.star, abbr: equipped?.abbr ?? avatar.weapon.name,
    };
    const rating = includeRating && avatar._source !== "mys" ? (await scorePanelArtifacts(avatar, theme)).rating : undefined;
    result.push({
      avatar, name: text(meta?.abbr) || avatar.name, star,
      fetter: travelerIds.has(avatar.id) || avatar.id === 10000117 || avatar.id === 10000118 ? 10 : avatar.fetter,
      talents, weapon, sets: completeSets(avatar),
      rating: rating && { score: rating.total, rank: rating.rank },
      isUnowned: undefined as boolean | undefined,
      selectionSummary: undefined as string | undefined,
    });
  }
  // Match the orderBy(...).reverse() in MIT miao-plugin models/Player.js.
  const sum = (talents: ReturnType<typeof panelTalentLevels>) =>
    talents.every(talent => talent) ? talents.reduce((total, talent) => total + talent!.original, 0) : 3;
  const optional = (left: number | undefined, right: number | undefined) =>
    left === right ? 0 : (right ?? Number.POSITIVE_INFINITY) - (left ?? Number.POSITIVE_INFINITY);
  type Row = typeof result[number];
  const compare = (a: Row, b: Row) => b.avatar.level - a.avatar.level || optional(a.star, b.star) ||
    optional(trials.has(a.avatar) ? undefined : sum(a.talents), trials.has(b.avatar) ? undefined : sum(b.talents)) ||
    (b.avatar.cons ?? 0) - (a.avatar.cons ?? 0) ||
    optional(a.weapon?.level, b.weapon?.level) || optional(a.weapon?.star, b.weapon?.star) ||
    optional(a.weapon?.affix, b.weapon?.affix) || optional(a.avatar.fetter, b.avatar.fetter);
  const compareOwned = (a: Row, b: Row) => compare(a, b) || b.avatar.id - a.avatar.id;
  if (!theaterRoster) {
    const ordered=result.sort(compareOwned);
    if (!filter?.query) return ordered;
    const characters=new Map<number,Record<string,unknown>>();
    if (filter.includeUnowned) {
      const key = (id: number) => travelerIds.has(id) ? "traveler" : [10000117,10000118].includes(id) ? "manekin" : String(id);
      const owned = new Set(Object.values(snapshot.avatars).map(avatar => key(avatar.id)));
      for (const entry of Object.values(theme.characters)) {
        const meta = object(entry), id = whole(meta?.id, Number.MAX_SAFE_INTEGER), name = text(meta?.name);
        if (!id || !name || owned.has(key(id)) || ![4,5].includes(Number(meta?.star))) continue;
        owned.add(key(id));
        const avatar: PanelAvatar = {id,name,elem:text(meta?.elem)==="multi"?"anemo":text(meta?.elem),level:1,star:whole(meta?.star,5),cons:0,talent:{},artis:{},_source:"unowned"};
        ordered.push({avatar,name:text(meta?.abbr)||name,star:avatar.star,fetter:undefined,talents:panelTalentLevels(avatar,meta),weapon:undefined,sets:[],rating:undefined,isUnowned:true,selectionSummary:undefined});
      }
    }
    for (const row of ordered) {
      signal?.throwIfAborted();
      const meta=object(theme.characters[row.avatar.id])??{};
      const detail=await theme.metadata?.("meta-gs","character",row.avatar.name,"data.json");
      characters.set(row.avatar.id,{...meta,id:row.avatar.id,name:row.avatar.name,detail,weaponTypeName:({sword:"单手剑",claymore:"双手剑",polearm:"长柄武器",bow:"弓",catalyst:"法器"}as Record<string,string>)[text(meta.weapon)]});
    }
    const filters=parseFilters(filter.query,{regionNames:[...talentRegions,"至冬","其他"],resolveCharacter:name=>[...characters.values()].find(c=>c.name===name||c.abbr===name)});
    if (filters.unknown.length) return [];
    if(filters.uid&&filters.uid!==snapshot.uid)return [];
    const matches = filterAndSortAvatars(ordered.map(row=>({...row.avatar,star:row.star,isUnowned:row.isUnowned,row})),filters,avatar=>characters.get(avatar.id),{
      getBody:avatar=>String(wifeCfg.daughter).split(/[,，]\s*/u).some(name=>name===avatar.name||name===text(characters.get(avatar.id)?.abbr))?"loli":"",
      getRegion:avatar=>{
        const fixed=REGION_OVERRIDE[avatar.id];if(fixed)return fixed;
        const detail=object(characters.get(avatar.id)?.detail),book=text(object(detail?.materials)?.talent);
        const family=/^「(.+)」/u.exec(book)?.[1];return family?bookGroups.get(family)?.region??"":"";
      },
      getRoles:(avatar,character)=>resolveCharacterRoles(avatar,character,usefulAttr),
      getArtiMains:(avatar,character)=>extractCharacterArtiMains(avatar,character,usefulAttr),
      getGender:avatar=>{
      const character=characters.get(avatar.id);
      for(const [group,entries]of Object.entries(wifeCfg)){
        const names=String(entries).split(/[,，]\s*/u).map(name=>name.trim());
        if(names.includes(avatar.name)||names.includes(text(character?.abbr)))return ['girlfriend','daughter'].includes(group)?'female':'male';
      }
      return resolveCharacterGender(avatar.id);
    }}).map(entry=>entry.row);
    const ownedMatches=matches.filter(row=>!row.isUnowned);
    const gold=summarizeCharacterGold(ownedMatches);
    const summary=$t("panel.upstream-20261220.filteredSummary",{owned:ownedMatches.length,total:matches.length,gold:gold.total,limited:gold.limited});
    return matches.map(row=>({...row,selectionSummary:summary}));
  }
  const owned = result.filter(row => !trials.has(row.avatar)).sort(compareOwned);
  // The original app inserts trial rows into the already sorted roster, then
  // sorts by element and training again, reversing the order of equal rows.
  const roster = new Map(owned.map(row => [row.avatar.id, row]));
  for (const row of result.filter(row => trials.has(row.avatar))) roster.set(row.avatar.id, row);
  return [...roster.values()].reverse().sort((a, b) => {
    const left = a.avatar.elem, right = b.avatar.elem;
    return left === right ? compare(a, b) : left < right ? 1 : -1;
  });
}

export type PanelStatistic = Awaited<ReturnType<typeof buildPanelStatistics>>[number];

export function summarizeCharacterGold(rows: readonly PanelStatistic[]) {
  const standardCharacters=new Set(["迪卢克","琴","七七","莫娜","刻晴","提纳里","迪希雅","梦见月瑞希"]);
  const standardWeapons=new Set(["天空之翼","阿莫斯之弓","天空之刃","风鹰剑","天空之傲","狼的末路","天空之脊","和璞鸢","天空之卷","四风原典"]);
  let total=0,limited=0;
  for(const row of rows){
    if(row.isUnowned)continue;
    const avatar=row.avatar;
    if(row.star===5&&!travelerIds.has(avatar.id)&&avatar.id!==10000062&&![10000117,10000118].includes(avatar.id)){
      const count=(avatar.cons??0)+1;total+=count;if(!standardCharacters.has(avatar.name))limited+=count;
    }
    if(row.weapon?.star===5&&row.weapon.name!=="星锋剑"){
      const count=Math.max(row.weapon.affix??1,1);total+=count;if(!standardWeapons.has(row.weapon.name))limited+=count;
    }
  }
  return {total,limited};
}

const bookDays = [$t("panel.statistics.text_3d8720d0ec"), $t("panel.statistics.text_6630eb959c"), $t("panel.statistics.text_1f197e24d6")];
const weekdays = [$t("panel.statistics.text_c430f4c12e"), $t("panel.statistics.text_d1378a68e6"), $t("panel.statistics.text_2961168962"), $t("panel.statistics.text_e9d3b01a5a"), $t("panel.statistics.text_572388f3b0"), $t("panel.statistics.text_f9aa11dbb1"), $t("panel.statistics.text_ee239f3943")];
const bookGroups = new Map<string, { group: number; region: string; days: string }>(talentSchedule.flatMap((names, index) => names.map((name, region) =>
  [name, { group: index, region: talentRegions[region]!, days: bookDays[index]! }] as const)));

type MaterialIcon = { readonly name: string; readonly icon: string };
type TrainingMaterials = {
  readonly weekly?: MaterialIcon;
  readonly talent?: MaterialIcon & { readonly region?: string; readonly days?: string };
  readonly open: boolean;
};
export type PanelStatisticRow = PanelStatistic & { readonly materials?: TrainingMaterials };

export function talentStatisticsDay(selection: TalentStatisticsSelection, now: number) {
  // China server reset is at 04:00 CST, which is 20:00 UTC on the preceding calendar date.
  const today = (new Date(now + 4 * 60 * 60 * 1000).getUTCDay() + 6) % 7 + 1;
  const selected = selection.day === "today" ? today : selection.day === "tomorrow" ? today % 7 + 1 : selection.day;
  return {
    today, selected,
    label: selected === undefined ? "" : weekdays[selected - 1]!,
  };
}

export async function buildTalentStatistics(rows: readonly PanelStatistic[], theme: PanelTheme, selection: TalentStatisticsSelection,
  now: number, signal?: AbortSignal) {
  const day = talentStatisticsDay(selection, now);
  const resolve = resolveGrowthMaterials(await theme.metadata?.("meta-gs", "material", "data.json"));
  const result: PanelStatisticRow[] = [];
  for (const row of rows) {
    signal?.throwIfAborted();
    if (selection.star && row.star !== selection.star) continue;
    const { avatar } = row;
    const location = travelerIds.has(avatar.id) ? [$t("panel.statistics.text_4bf6868aa0"), avatar.elem] : [avatar.name];
    const detail = await theme.metadata?.("meta-gs", "character", ...location, "data.json");
    const materials = object(detail?.materials);
    const talentName = text(materials?.talent), weeklyName = text(materials?.weekly);
    const book = resolve(talentName);
    const week = resolve(weeklyName);
    const family = /^「(.+)」/u.exec(talentName)?.[1];
    const schedule = family ? bookGroups.get(family) : undefined;
    const known = book?.icon.startsWith("meta-gs/material/talent/");
    if (day.selected !== undefined && day.selected !== 7 && (!known || schedule?.group !== (day.selected - 1) % 3)) continue;
    const talent = known && book ? { name: family ?? talentName, icon: book.icon, region: schedule?.region, days: schedule?.days } : undefined;
    const weekly = week?.icon.startsWith("meta-gs/material/weekly/") ? { name: weeklyName, icon: week.icon } : undefined;
    result.push({ ...row, materials: { weekly, talent, open: !!talent && !!schedule && (day.today === 7 || schedule.group === (day.today - 1) % 3) } });
  }
  return { rows: result, day };
}
