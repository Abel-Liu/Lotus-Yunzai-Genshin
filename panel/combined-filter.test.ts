import {expect,test} from 'bun:test';
import {matchGenshinPanel} from './model.ts';
import {buildPanelStatistics} from './statistics.ts';
import {readPanelTheme} from './theme.ts';
import {readPanelPreset} from './lolomi/presets.ts';
test('combined selector keeps explicit archive separate from filters',()=>{
 expect(matchGenshinPanel('#角色 五星 雷系 女 档案2')).toMatchObject({type:'statistics',profileId:2,statisticsFilter:{query:'五星 雷系 女'}});
 expect(matchGenshinPanel('#角色 五星 钟离')).toMatchObject({statisticsFilter:{query:'五星 钟离'}});
});
test('combined list intersects categories, unions a named character, preserves same-group training order',async()=>{
 const theme=await readPanelTheme(),snapshot=await readPanelPreset('jx',theme);
 const filter={elements:[],query:'五星 雷系 女'};
 const rows=await buildPanelStatistics(snapshot,theme,undefined,false,undefined,filter);
 expect(rows.length).toBeGreaterThan(0);
 expect(rows.every(r=>r.star===5&&r.avatar.elem==='electro')).toBe(true);
 expect(rows.some(r=>r.avatar.name==='雷电将军')).toBe(true);
 expect(rows.some(r=>r.avatar.name==='赛诺')).toBe(false);
 const union=await buildPanelStatistics(snapshot,theme,undefined,false,undefined,{...filter,query:'钟离 五星 雷系 女'});
 expect(union[0]?.avatar.name).toBe('钟离');
 expect(union.length).toBe(rows.length+1);
 const invalid=await buildPanelStatistics(snapshot,theme,undefined,false,undefined,{...filter,query:'unknown-condition'});
 expect(invalid).toHaveLength(0);
});
