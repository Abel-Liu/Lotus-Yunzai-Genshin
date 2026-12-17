export interface Filters {readonly hasFilter:boolean; readonly unknown:readonly string[];readonly uid:string;}
export function parseFilters(input:string,options?:{resolveCharacter?:(name:string)=>unknown}):Filters;
export function filterAndSortAvatars<T>(avatars:T[],filters:Filters,getCharacter:(avatar:T)=>unknown,context?:{wifeData?:unknown;getGender?:(avatar:T,character:unknown)=>string}):T[];

export function resolveCharacterGender(id:number,wifeData?:unknown):string;
