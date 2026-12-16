import{expect,test}from'bun:test';
import{resolveArtifactEffects,resolveWeaponEffects,normalizeModifierFields}from'./equipment.ts';
import{nativeWeaponEffects}from'../lolomi/native.ts';
import catalyst from'../miao/damage/catalyst.ts';
import type{RuleBuff,RuleContext,Step,StaticStep}from'../miao/damage/rule-types.ts';
const step:Step=(start,delta=start/4)=>[start,start+delta,start+2*delta,start+3*delta,start+4*delta,start+5*delta];
const fixed:StaticStep=(key,start,delta)=>({title:'',isStatic:true,refine:{[key]:step(start,delta)}});
test('one item effect is selected without stacking the fallback copy',()=>{
 const fallback={title:'fallback',data:{atkPct:999}};
 expect(resolveArtifactEffects('__missing__',4,[fallback])).toEqual([fallback]);
 expect(resolveArtifactEffects('昔日宗室之仪',2,[fallback])).not.toContain(fallback);
});
test('Gilded Dreams zero teammates stays explicit',()=>{
 const effect=resolveArtifactEffects<RuleBuff>('饰金之梦',4,[])[0]!;
 const ctx={params:{mArtisDiffCount:0}}as unknown as RuleContext;
 const read=(name:string)=>(effect.data![name]as(context:RuleContext)=>number)(ctx);
 expect(read('mastery')).toBe(0);expect(read('atkPct')).toBe(42);expect(read('sameCount')).toBe(3);
});
test('Moonlit weapon critical bonus requires the supported reaction condition',()=>{
 const effects=catalyst(step,fixed)['真语秘匣']as readonly RuleBuff[];
 const resolved=resolveWeaponEffects('真语秘匣',{},5,effects);
 const crit=resolved.find(e=>e.refine?.cdmg)!;
 expect(crit.check!({params:{Moonsign:0},element:'火'}as unknown as RuleContext)).toBe(false);
 expect(crit.check!({params:{Moonsign:1},element:'风'}as unknown as RuleContext)).toBe(false);
 expect(crit.check!({params:{Moonsign:1},element:'草'}as unknown as RuleContext)).toBe(true);
 expect(crit.refine!.cdmg![4]).toBe(72);
});
test('constant refinement modifiers survive the legacy table boundary',()=>{
 const rust=nativeWeaponEffects('弓藏',{},5)as RuleBuff[];
 expect(rust.some(row=>typeof row.data?.a2Dmg==='function'&&row.data.a2Dmg({refine:4}as unknown as RuleContext)===-10)).toBe(true);
 const fruit=nativeWeaponEffects('盈满之实',{},5)as RuleBuff[];
 expect(fruit.some(row=>typeof row.data?.atkPct==='function'&&row.data.atkPct({refine:4}as unknown as RuleContext)===-25)).toBe(true);
});
test('reaction modifier aliases preserve values and leave the source intact',()=>{
 const raw:{title:string;data:Record<string,number>}={title:'value [stellarVortexCpct]',data:{stellarVortexCpct:20}};
 const adapted=normalizeModifierFields(raw);
 expect(adapted.data).toEqual({starSwirlCryoCpct:20});expect(adapted.title).toBe('value [starSwirlCryoCpct]');
 expect(raw.data).toEqual({stellarVortexCpct:20});
});
