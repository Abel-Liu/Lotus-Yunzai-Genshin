// @ts-nocheck — Fixed upstream formula source. The module adapter validates inputs and outputs.
import {calculateDamage} from '../../calculation/damage-core.ts';
import { eleBaseDmg, erTitle, breakBaseDmg, cryBaseDmg, elationBaseDmg, stellarConductNum } from './DmgCalcMeta.ts'
import DmgMastery from './DmgMastery.ts'
import lodash from '../compat.ts'

let DmgCalc = {
  calcRet: calculateDamage,
  getDmgFn (data) {
    let { showDetail, attr, ds, game } = data
    let { calc } = ds

    let dmgFn = function (pctNum = 0, talent = false, ele = false, basicNum = 0, mode = 'talent', dynamicData = false) {
      if (ele) {
        ele = erTitle[ele] || ele
      }
      if (game === 'sr') {
        // 星铁meta数据天赋为百分比前数字
        pctNum = pctNum * 100
      }
      return DmgCalc.calcRet({ pctNum, talent, ele, basicNum, mode, dynamicData }, data)
    }

    dmgFn.withAttr = function (overrides = {}) {
      const nextAttr = lodash.merge(lodash.cloneDeep(attr), lodash.cloneDeep(overrides))
      return DmgCalc.getDmgFn({ ...data, attr: nextAttr, ds: { ...ds, attr: nextAttr } })
    }

    dmgFn.withParams = function (overrides = {}) {
      const nextParams = { ...data.params, ...overrides }
      return DmgCalc.getDmgFn({ ...data, params: nextParams, ds: { ...ds, params: nextParams } })
    }

    dmgFn.basic = function (basicNum = 0, talent = false, ele = false, dynamicData = false) {
      return dmgFn(0, talent, ele, basicNum, 'basic', dynamicData)
    }

    dmgFn.reaction = function (ele = false, talent = 'fy') {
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
      return dmgFn(0, talent, ele, 0, 'basic')
    }

    // basicNum：某些基础值增伤buff单轮循环仅生效一次，自行传入对应buff参数作为本次伤害加算
    dmgFn.dynamic = function (pctNum = 0, talent = false, dynamicData = false, ele = false, basicNum = 0) {
      return dmgFn(pctNum, talent, ele, basicNum, 'talent', dynamicData)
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
