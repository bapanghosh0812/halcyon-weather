import type { Dict } from '../en.ts';
import { ai } from './de/ai.ts';
import { core } from './de/core.ts';
import { help } from './de/help.ts';
import { more } from './de/more.ts';
import { screens } from './de/screens.ts';

/** Deutsch */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
