import type { Dict } from '../en.ts';
import { ai } from './pt/ai.ts';
import { core } from './pt/core.ts';
import { help } from './pt/help.ts';
import { more } from './pt/more.ts';
import { screens } from './pt/screens.ts';

/** Português */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
