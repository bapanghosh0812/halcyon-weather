import type { Dict } from '../en.ts';
import { ai } from './ar/ai.ts';
import { core } from './ar/core.ts';
import { help } from './ar/help.ts';
import { more } from './ar/more.ts';
import { screens } from './ar/screens.ts';

/** العربية */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
