import type { Dict } from '../en.ts';
import { ai } from './tr/ai.ts';
import { core } from './tr/core.ts';
import { help } from './tr/help.ts';
import { more } from './tr/more.ts';
import { screens } from './tr/screens.ts';

/** Türkçe */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
