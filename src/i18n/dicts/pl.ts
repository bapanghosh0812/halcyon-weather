import type { Dict } from '../en.ts';
import { ai } from './pl/ai.ts';
import { core } from './pl/core.ts';
import { help } from './pl/help.ts';
import { more } from './pl/more.ts';
import { screens } from './pl/screens.ts';

/** Polski */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
