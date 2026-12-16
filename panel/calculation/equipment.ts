import {nativeArtifactEffects,nativeWeaponEffects}from'../lolomi/native.ts';
import type{Json}from'../model.ts';
const reviewedWeapons=new Set(['掠食者','真语秘匣','弓藏','银昼']);
function differentElements(params:Readonly<Record<string,unknown>>){
 const value=Number(params.mArtisDiffCount??3);return Number.isFinite(value)?Math.max(0,Math.min(3,Math.trunc(value))):3;
}
export function resolveArtifactEffects<T>(name:string,pieces:number,fallback:readonly T[]):readonly T[]{
 if(name==='肇史之遗'&&fallback.length)return fallback;
 const effects=nativeArtifactEffects(name,pieces);
 if(name==='饰金之梦'&&pieces===4&&effects.length)return effects.map(effect=>({...effect as object,data:{
  mArtisDiffCount:({params}:{params:Json})=>differentElements(params),
  sameCount:({params}:{params:Json})=>3-differentElements(params),
  mastery:({params}:{params:Json})=>differentElements(params)*50,
  atkPct:({params}:{params:Json})=>(3-differentElements(params))*14,
 }})) as unknown as readonly T[];
 return effects.length?effects as readonly T[]:fallback;
}
export function resolveWeaponEffects<T>(name:string,weapon:Json,affix:number,fallback:readonly T[]):readonly T[]{
 if(reviewedWeapons.has(name)&&fallback.length)return fallback;
 const effects=nativeWeaponEffects(name,weapon,affix);return effects.length?effects as readonly T[]:fallback;
}
export const reactionModifierAliases:Readonly<Record<string,string>>={stellarSwirl:'stellarVortex',stellarVortex:'starSwirlCryo'};
export function normalizeModifierFields<T extends {data?:Readonly<Record<string,unknown>>;title?:unknown}>(buff:T):T{
 const replacements=new Map<string,string>();const data:Record<string,unknown>={};
 for(const[key,value]of Object.entries(buff.data??{})){
  const prefix=Object.keys(reactionModifierAliases).find(name=>key.startsWith(name)&&/^[A-Z]/.test(key.slice(name.length)));
  const target=prefix?reactionModifierAliases[prefix]+key.slice(prefix.length):key;
  replacements.set(key,target);data[target]=value;
 }
 const rename=(title:unknown)=>typeof title==='string'?[...replacements].reduce((s,[from,to])=>s.replaceAll('['+from+']','['+to+']'),title):title;
 const original=buff.title;
 return {...buff,data,title:typeof original==='function'?(...args:unknown[])=>rename(original(...args)):rename(original)};
}
