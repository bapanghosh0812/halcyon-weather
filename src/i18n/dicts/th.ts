import type { Dict } from '../en.ts';
import { ai } from './th/ai.ts';
import { core } from './th/core.ts';
import { help } from './th/help.ts';
import { more } from './th/more.ts';
import { screens } from './th/screens.ts';
/** ไทย */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
