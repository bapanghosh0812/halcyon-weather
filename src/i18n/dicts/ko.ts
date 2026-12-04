import type { Dict } from '../en.ts';
import { ai } from './ko/ai.ts';
import { core } from './ko/core.ts';
import { help } from './ko/help.ts';
import { more } from './ko/more.ts';
import { screens } from './ko/screens.ts';
/** 한국어 */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
