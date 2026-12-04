import type { Dict } from '../en.ts';
import { ai } from './id/ai.ts';
import { core } from './id/core.ts';
import { help } from './id/help.ts';
import { more } from './id/more.ts';
import { screens } from './id/screens.ts';

/** Bahasa Indonesia */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
