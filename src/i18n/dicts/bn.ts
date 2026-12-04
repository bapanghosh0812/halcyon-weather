import type { Dict } from '../en.ts';
import { ai } from './bn/ai.ts';
import { core } from './bn/core.ts';
import { help } from './bn/help.ts';
import { more } from './bn/more.ts';
import { screens } from './bn/screens.ts';

/** বাংলা */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
