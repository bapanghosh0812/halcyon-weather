import type { Dict } from '../en.ts';
import { ai } from './nl/ai.ts';
import { core } from './nl/core.ts';
import { help } from './nl/help.ts';
import { more } from './nl/more.ts';
import { screens } from './nl/screens.ts';

/** Nederlands */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
