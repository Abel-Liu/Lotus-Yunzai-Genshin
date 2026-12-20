export interface Filters {readonly hasFilter:boolean; readonly unknown:readonly string[];readonly uid:string; readonly summary:string;}
export const REGION_OVERRIDE: Readonly<Record<number, string>>;
export function parseFilters(input:string,options?:{resolveCharacter?:(name:string)=>unknown;regionNames?:readonly string[]}):Filters;
export function filterAndSortAvatars<T>(avatars:T[],filters:Filters,getCharacter:(avatar:T)=>unknown,context?:{
  wifeData?:unknown;getGender?:(avatar:T,character:unknown)=>string;
  getBody?:(avatar:T,character:unknown)=>string;getRegion?:(avatar:T,character:unknown)=>string;
  getRoles?:(avatar:T,character:unknown)=>ReturnType<typeof resolveCharacterRoles>;
  getArtiMains?:(avatar:T,character:unknown)=>ReturnType<typeof extractCharacterArtiMains>;
}):T[];
export function resolveCharacterRoles(avatar:unknown,character:unknown,usefulAttr:unknown):{survival:Set<string>;debuff:Set<string>};
export function extractCharacterArtiMains(avatar:unknown,character:unknown,usefulAttr:unknown):{sands:Set<string>;goblet:Set<string>;circlet:Set<string>};

export function resolveCharacterGender(id:number,wifeData?:unknown):string;
