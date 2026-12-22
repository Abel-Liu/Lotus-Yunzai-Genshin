import {expect,test}from'bun:test';
import {buffs,details}from'./lolomi/rules/班尼特/calc_llm.ts';
test('Bennett field attack respects C0 HP threshold and C1 override',()=>{
 const buff=buffs.find((b:any)=>typeof b.title === 'string' && b.title.startsWith('「美妙旅程」：'))!;
 for(const[cons,hp,enabled]of [[0,70,false],[0,71,true],[1,10,true]] as const){
  const ctx:any={cons,params:{q:true,hpPercent:hp},attr:{atk:{base:1000}},talent:{q:{攻击力加成比例:100}}};
  expect((buff as any).check(ctx)).toBe(enabled);
  expect((buff as any).data.atkPlus(ctx)).toBe(1000);
 }
 expect((buff as any).check({cons:1,params:{q:false}})).toBeFalse();
});
test('Bennett C4 charged-skill follow-up is included in first-stage total only',()=>{
 const row=details.find((r:any)=>r.title==='「热情过载」一段蓄力总伤')!;
 const dmg=(n:number)=>({dmg:n,avg:n});
 for(const[cons,value]of [[0,30],[4,57]]){
  expect((row as any).dmg({cons,talent:{e:{一段蓄力伤害2:[10,20]}}},dmg)).toEqual({dmg:value,avg:value});
 }
});
