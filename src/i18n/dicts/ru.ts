import type { Dict } from '../en.ts';
import { ai } from './ru/ai.ts';
import { core } from './ru/core.ts';
import { help } from './ru/help.ts';
import { more } from './ru/more.ts';
import { screens } from './ru/screens.ts';

/** Русский */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
