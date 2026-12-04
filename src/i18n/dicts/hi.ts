import type { Dict } from '../en.ts';
import { ai } from './hi/ai.ts';
import { core } from './hi/core.ts';
import { help } from './hi/help.ts';
import { more } from './hi/more.ts';
import { screens } from './hi/screens.ts';

/** हिन्दी */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
