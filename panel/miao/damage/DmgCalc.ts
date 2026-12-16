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
  getDmgFn (data: DamageFunctionInputs): DamageCalculator {
    let { showDetail, attr, ds, game } = data
    let { calc } = ds

    const dmgFn = function (pctNum = 0, talent: string | false = false, ele: string | false = false, basicNum = 0, mode = 'talent',
      dynamicData: DynamicDamage | false = false, params: Params | false = false) {
      if (ele) {
        ele = erTitle[ele] || ele
      }
      if (game === 'sr') {
        // 星铁meta数据天赋为百分比前数字
        pctNum = pctNum * 100
      }
      return DmgCalc.calcRet({ pctNum, talent, ele, basicNum, mode, dynamicData, params }, data)
    } as DamageCalculator

    dmgFn.basic = function (basicNum = 0, talent = false, ele = false, dynamicData = false, params= false) {
      return dmgFn(0, talent, ele, basicNum, 'basic', dynamicData, params)
    }

    dmgFn.reaction = function (ele = false, params = false, talent = 'fy') {
      switch (ele) {
        // 击破持续伤害
        case 'shock':
        case 'burn':
        case 'windShear':
        case 'bleed': {
          talent = 'dot'
          break
        }
        // 击破伤害
        case 'superBreak':
        case 'lightningBreak':
        case 'fireBreak':
        case 'windBreak':
        case 'physicalBreak':
        case 'quantumBreak':
        case 'imaginaryBreak':
        case 'iceBreak': {
          talent = 'break'
          break
        }
        default:
          break
      }
      return dmgFn(0, talent, ele, 0, 'basic', false, params)
    }

    dmgFn.dynamic = function (pctNum = 0, talent = false, dynamicData = false, ele = false, params= false) {
      return dmgFn(pctNum, talent, ele, 0, 'talent', dynamicData, params)
    }

    // 计算治疗
    dmgFn.heal = function (num) {
      if (showDetail) {
        console.log(num, calc(attr.heal), attr.heal.inc)
      }
      return {
        avg: num * (1 + calc(attr.heal) / 100 + attr.heal.inc / 100)
      }
    }

    // 计算护盾
    dmgFn.shield = function (num) {
      if (showDetail) {
        console.log(num, calc(attr.shield), calc(attr.shield.inc))
      }
      return {
        avg: num * (calc(attr.shield) / 100) * (attr.shield.inc / 100)
      }
    }

    // 扩散方法
    dmgFn.swirl = function () {
      return dmgFn(0, 'fy', 'swirl')
    }

    return dmgFn
  }
}
export default DmgCalc
