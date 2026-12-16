import {test,expect} from 'bun:test';
import {estimatePanelDamage} from './damage.ts';
import {readPanelPreset} from './lolomi/presets.ts';
import {readPanelTheme} from './theme.ts';
import {characterDamageRules} from './miao/damage/character-rules.ts';
import artifacts from './miao/damage/artifact-rules.ts';
import bow from './miao/damage/bow.ts';
import {lolomiArtifactWeights} from './lolomi/artifact-weights.ts';
const theme=await readPanelTheme();
for(const code of ['jx','hb','fz','by','pm']as const)test(`upstream 20261216 ${code} new rotations stay finite`,async()=>{
 const snapshot=await readPanelPreset(code,theme);
 for(const name of ['萍末','青枰']){
  const avatar=Object.values(snapshot.avatars).find(a=>a.name===name);if(!avatar){expect(code).toBe('fz');continue;}
  const result=await estimatePanelDamage(avatar,theme,undefined,103,{includeComparison:false});
  if(!('rows'in result))throw Error(result.message);
  expect(result.ruleAuthors).toEqual(['洛洛米']);
  expect(result.rows.some(r=>typeof r.average==='number'&&Number.isFinite(r.average)&&r.average>0)).toBe(true);
 }
});
test('stellar crit effects remain separate from global crit',()=>{
 expect(characterDamageRules['安娜丝塔夏']!().details.length).toBeGreaterThan(0);
 expect(artifacts['肇史之遗']![4]).toMatchObject({data:{cpct:20,stellarCpct:20}});
 const step=(v:number,delta=v/3)=>[v,v+delta,v+2*delta,v+3*delta,v+4*delta,v+5*delta]as const;
 expect(bow(step,()=>({} as never))['银昼']).toMatchObject({refine:{stellarCdmg:[40,52,64,76,88,100]}});
 expect(lolomiArtifactWeights['萍末'].atk).toBe(100);expect(lolomiArtifactWeights['青枰'].dmg).toBe(100);
});
