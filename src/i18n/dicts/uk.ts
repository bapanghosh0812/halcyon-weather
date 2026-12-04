import type { Dict } from '../en.ts';
import { ai } from './uk/ai.ts';
import { core } from './uk/core.ts';
import { help } from './uk/help.ts';
import { more } from './uk/more.ts';
import { screens } from './uk/screens.ts';

/** Українська */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
