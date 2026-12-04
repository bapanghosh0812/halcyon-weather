import type { Dict } from '../en.ts';
import { ai } from './it/ai.ts';
import { core } from './it/core.ts';
import { help } from './it/help.ts';
import { more } from './it/more.ts';
import { screens } from './it/screens.ts';

/** Italiano */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
