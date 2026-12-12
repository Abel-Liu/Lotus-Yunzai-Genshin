import { expect, test } from 'bun:test';
import { estimatePanelDamage } from './damage.ts';
import { readPanelPreset } from './lolomi/presets.ts';
import { readNativeTables } from './lolomi/native.ts';
import type { PanelTheme, } from './theme.ts';
import type { PanelAvatar } from './model.ts';

const theme: PanelTheme = { characters: {}, artifacts: new Map(), artifactSets: new Map(), async picture() {} };
const calculate = async (avatar: PanelAvatar) => {
  const result = await estimatePanelDamage(avatar, theme, undefined, 103, { includeComparison: false });
  if (!('rows' in result)) throw new Error(result.message);
  expect(result.ruleAuthors).toEqual(['洛洛米']);
  return result.rows;
};
import { withStdTeam } from './lolomi/rules/util.ts';
test('Lolomi complements the active constellation tier at runtime', () => {
  const details = withStdTeam('胡桃', [], [], { templateteam: true })([
    { title: () => '标配 示例', dmg: () => 1 }, { title: 'end' },
  ]);
  for (const [cons, labels] of [[0, ['标配 示例','高配 示例']], [2,['低配 示例','高配 示例']], [6,['低配 示例','标配 示例']]] as const) {
    expect(details.slice(1, 3).map((row: { title(ctx: { cons: number }): string }) => row.title({ cons }))).toEqual([...labels]);
  }
});
for (const id of ['10000046', '10000106']) {
  test('Lolomi rotation ' + id, async () => {
    const avatar = (await readPanelPreset('jx', theme)).avatars[id]!;
    for (const cons of [0, 2, 6]) {
      const rows = await calculate({ ...avatar, cons });
      expect(rows.some(r => Number(r.average) > 0)).toBe(true);
      const rotations = rows.filter(r => r.title.includes("站场总伤"));
      expect(rotations.length).toBeGreaterThanOrEqual(3);
      expect(rotations.every(r => Number.isFinite(r.average) && Number(r.average) > 0)).toBe(true);
    }
  });
}
