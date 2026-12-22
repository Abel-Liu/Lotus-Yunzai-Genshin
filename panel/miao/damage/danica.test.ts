import {expect,test} from "bun:test";
import {danicaRule} from "./danica.ts";
import type {RuleContext} from "./rule-types.ts";
test("Danica C1 doubles both attack gain and its cap without altering the combat formula rows",()=>{
 const r=danicaRule();expect(r.details).toHaveLength(7);
 const detail=r.details[6]!;
 if(typeof detail === "function") throw Error("expected direct rule");
 for(const [cons,expected]of [[0,1000],[1,2000],[6,2000]]){
  const ctx={cons,attr:{atk:10000},calc:(v:number)=>v,talent:{q:{攻击力加成比例:20,攻击力加成上限:1000}}} as unknown as RuleContext;
  expect((detail.dmg as Function)(ctx,{})).toEqual({avg:expected});
 }
 expect(r.defDmgIdx).toBe(3);
});
