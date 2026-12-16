import {calculateDamage} from '../../calculation/damage-core.ts';
import {createDamageCalculator} from '../../calculation/api.ts';
export default {calcRet: calculateDamage, getDmgFn: (data: any) => createDamageCalculator(data)};
