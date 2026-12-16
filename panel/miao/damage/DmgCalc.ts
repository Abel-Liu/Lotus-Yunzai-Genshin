import {createDamageCalculator} from '../../calculation/api.ts';
import {calculateDamage} from '../../calculation/damage-core.ts';
/*
* 伤害计算 - 计算伤害
* */
import { eleBaseDmg, erTitle, breakBaseDmg, cryBaseDmg, elationBaseDmg, erType } from './DmgCalcMeta.ts'
import DmgMastery from './DmgMastery.ts'
import lodash from './compat.ts'
import type { AttributeState, CalculateAttribute } from './DmgAttr.ts'
import type { DamageCalculator, DamageResult, DynamicDamage, Params } from './rule-types.ts'

interface DamageInputs {
  pctNum: number;
  talent: string | false;
  ele: string | false;
  basicNum: number;
  mode: string;
  dynamicData: DynamicDamage | false;
  params: Params | false;
}
export interface DamageFunctionInputs {
  ds: { calc: CalculateAttribute; [key: string]: unknown };
  attr: AttributeState;
  level?: number;
  enemyLv: number;
  showDetail?: boolean;
  game: "gs" | "sr";
  params?: Params;
  reactionModifiers?:Readonly<Record<string,string>>;
}
type SkillModifier = Record<"pct" | "dmg" | "enemydmg" | "cpct" | "cdmg" | "def" | "ignore" | "multi" | "plus", number>;

let DmgCalc = {
  calcRet(fnArgs: DamageInputs, data: DamageFunctionInputs): DamageResult {
    const reaction = {
      factor: (element: string) => DmgMastery.getBasePct(element, data.attr.element, fnArgs.talent, fnArgs.params),
      share: false,
      mastery: (element: string) => DmgMastery.getMultiple(element, data.ds.calc(data.attr.mastery)),
    };
    return calculateDamage({...fnArgs, basicNum: fnArgs.mode === 'basic' ? fnArgs.basicNum : 0, reaction}, data);
  },
  getDmgFn(data: DamageFunctionInputs) {
    return createDamageCalculator({...data, includeFlatBase: false, reactionAliases: erTitle, reaction: {
      factor: (element, talent, params, characterElement) => DmgMastery.getBasePct(element, characterElement, talent, params),
      mastery: (element, mastery) => DmgMastery.getMultiple(element, mastery), share: false,
    }});
  }
}
export default DmgCalc
