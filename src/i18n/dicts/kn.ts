import type { Dict } from '../en.ts';
import { ai } from './kn/ai.ts';
import { core } from './kn/core.ts';
import { help } from './kn/help.ts';
import { more } from './kn/more.ts';
import { screens } from './kn/screens.ts';

/** ಕನ್ನಡ */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
