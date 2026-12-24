// Other fair names for everyday things, so a learner who says a good word for a picture is understood: “chips” for
// crisps, “couch” for a sofa, “eraser” for a rubber. Pure, for any game or task where a learner speaks or types.
import { nounOf } from './nounPhrase';

const SAME: string[][] = [
  // Food and drink
  ['crisps', 'chips', 'potato chips'], ['toast', 'bread', 'toasted bread'], ['juice', 'orange juice', 'fruit juice'], ['jam', 'jelly', 'strawberry jam'], ['chocolate', 'chocolate bar', 'bar of chocolate'],
  ['nuts', 'peanuts', 'almonds', 'hazelnuts'], ['water', 'bottle of water'], ['milk', 'carton of milk', 'glass of milk'], ['coffee', 'cup of coffee'], ['biscuits', 'cookies'], ['sandwich', 'toastie'],
  ['cola', 'coke'], ['sweets', 'candy', 'candies'], ['prawns', 'shrimps'], ['aubergine', 'eggplant'], ['courgette', 'zucchini'],
  // Clothes
  ['jumper', 'sweater', 'pullover'], ['trousers', 'pants', 'jeans'], ['trainers', 'sneakers', 'running shoes', 'shoes'], ['coat', 'jacket'], ['T-shirt', 'tee shirt', 'top'], ['sandals', 'flip-flops'], ['sunglasses', 'glasses', 'shades'], ['tie', 'necktie'], ['hat', 'sun hat'],
  // In class
  ['rubber', 'eraser'], ['glue', 'glue bottle'], ['notebook', 'exercise book'], ['coloured pencils', 'colouring pencils', 'crayons'], ['laptop', 'computer', 'laptop computer'], ['board', 'whiteboard', 'blackboard'], ['clock', 'wall clock'], ['desk', 'table'], ['paper', 'sheets of paper', 'papers'], ['bin', 'rubbish bin', 'trash can'],
  // At home
  ['cooker', 'oven', 'stove'], ['fridge', 'refrigerator'], ['kettle', 'teapot'], ['sink', 'washbasin', 'basin'], ['wardrobe', 'closet', 'cupboard'], ['bookcase', 'bookshelf', 'shelves'], ['carpet', 'rug', 'mat'], ['sofa', 'couch', 'settee'], ['television', 'TV', 'telly'], ['pillow', 'cushion'], ['lamp', 'light'], ['tap', 'faucet'], ['gate', 'fence'],
  // Animals, going places
  ['hen', 'chicken'], ['rabbit', 'bunny'], ['parrot', 'bird'], ['monkey', 'ape', 'chimpanzee'], ['mobile phone', 'phone', 'mobile', 'cell phone'], ['bike', 'bicycle'], ['car', 'automobile'], ['lorry', 'truck'], ['plane', 'aeroplane', 'airplane'],
];
const key = (word: string) => nounOf(word).toLocaleLowerCase(), one = (word: string) => key(word).replace(/s$/, '');

/** The word and its other fair names. One that belongs to another card in the game is left out: with a hen and a chicken, “chicken” is only the chicken. */
export function namesFor(word: string, others: readonly string[] = []): string[] {
  const own = key(word), taken = new Set(others.filter(o => key(o) !== own).map(one)), found = SAME.find(list => list.some(w => key(w) === own));
  return [nounOf(word), ...(found ?? []).filter(w => key(w) !== own && !taken.has(one(w)))];
}
