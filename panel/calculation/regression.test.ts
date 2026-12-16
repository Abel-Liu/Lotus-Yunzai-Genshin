import {expect,test} from 'bun:test';
import fixtures from './regression-fixtures.json';
import {estimatePanelDamage} from '../damage.ts';
import {readPanelTheme} from '../theme.ts';
import {readPanelPreset} from '../lolomi/presets.ts';
const theme=await readPanelTheme();
for(const sample of fixtures)test(`shared arithmetic: ${sample.mode} ${sample.name}`,async()=>{
 const snapshot=await readPanelPreset('jx',theme);
 const avatar=Object.values(snapshot.avatars).find(a=>a.name===sample.name)!;
 const model=await estimatePanelDamage(avatar,theme,undefined,103,{includeComparison:false,useMiao:sample.mode==='compatibility'});
 if(!('rows'in model))throw Error(model.message);
 for(const hit of sample.hits){
  const actual=model.rows.find(r=>r.title===hit.title)!;
  expect(actual).toBeDefined();expect(actual.average).toBeCloseTo(hit.average,8);
  if(hit.crit!==undefined)expect(actual.crit).toBeCloseTo(hit.crit,8);
 }
});
