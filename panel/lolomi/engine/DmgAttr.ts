import attributes from '../../calculation/attributes.ts';
import mastery from './DmgMastery.ts';
export default {...attributes, calcAttr(input: Parameters<typeof attributes.calcAttr>[0]) {
  return attributes.calcAttr({...input, reactionBasePct: mastery.getBasePct});
}};
