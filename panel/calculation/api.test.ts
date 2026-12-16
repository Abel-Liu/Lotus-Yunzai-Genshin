import {expect,test} from 'bun:test';
import attributes from './attributes.ts';
import AttributeValue from './attribute-value.ts';
import {createDamageCalculator} from './api.ts';
const base=()=>{
 const attr=attributes.getAttr({attr:{atk:100,atkBase:100,mastery:100,cpct:50,cdmg:100,staticAttr:{dmg:{plus:0}}},weapon:{affix:1},char:{elem:'cryo'},game:'gs'});
 const params={};return {attr,params,ds:attributes.getDs(attr,{level:90,cons:0,trees:{}},params),game:'gs' as const,level:90,enemyLv:103};
};
test('parameter and attribute forks stay isolated',()=>{
 const run=createDamageCalculator(base());const before=run.reaction('lunarCharged').avg;
 expect(before).toBeGreaterThan(0);
 expect(run.withParams({lunarShare:.5}).reaction('lunarCharged').avg).toBeCloseTo(before*.5,10);
 expect(run.withAttr({mastery:AttributeValue.create({base:500,plus:0,pct:0,inc:0})}).reaction('lunarCharged').avg).toBeGreaterThan(before);
 expect(run.reaction('lunarCharged').avg).toBe(before);
});
test('reaction argument forms and independent base inputs normalize consistently',()=>{
 const run=createDamageCalculator(base());
 expect(run.reaction('lunarCharged','fy')).toEqual(run.reaction('lunarCharged',{},'fy'));
 expect(run.basic(100,'e')).toEqual(run.dynamic(0,'e',false,false,100));
 const ordinary=run.dynamic(100,'e').avg;
 expect(run.dynamic(100,'e',false,false,100).avg).toBeCloseTo(ordinary*2,10);
});
test('generic stellar modifiers apply once across compatible skill signatures',()=>{
 const scope=base(),boost={...scope.attr.stellar as Record<string,number>,cpct:20,cdmg:40};
 const ordinary=createDamageCalculator(scope),enhanced=ordinary.withAttr({stellar:boost});
 const reference=ordinary.basic(100,'e','stellarConduct');
 const hit=enhanced.basic(100,'e','stellarConduct');
 expect(hit).toEqual(enhanced.basic(100,'stellar','stellarConduct'));
 expect(hit.dmg).toBeCloseTo(reference.dmg!*1.2,8);
 expect(enhanced.basic(100,'e')).toEqual(ordinary.basic(100,'e'));
});
