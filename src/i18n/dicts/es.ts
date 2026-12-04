import type { Dict } from '../en.ts';
import { ai } from './es/ai.ts';
import { core } from './es/core.ts';
import { help } from './es/help.ts';
import { more } from './es/more.ts';
import { screens } from './es/screens.ts';

/** Español */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
