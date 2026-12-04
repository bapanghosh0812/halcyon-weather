import type { Dict } from '../en.ts';
import { ai } from './zh/ai.ts';
import { core } from './zh/core.ts';
import { help } from './zh/help.ts';
import { more } from './zh/more.ts';
import { screens } from './zh/screens.ts';
/** 中文 */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
