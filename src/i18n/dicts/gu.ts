import type { Dict } from '../en.ts';
import { ai } from './gu/ai.ts';
import { core } from './gu/core.ts';
import { help } from './gu/help.ts';
import { more } from './gu/more.ts';
import { screens } from './gu/screens.ts';

/** ગુજરાતી */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
