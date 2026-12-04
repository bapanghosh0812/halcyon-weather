import type { Dict } from '../en.ts';
import { ai } from './ja/ai.ts';
import { core } from './ja/core.ts';
import { help } from './ja/help.ts';
import { more } from './ja/more.ts';
import { screens } from './ja/screens.ts';
/** 日本語 */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
