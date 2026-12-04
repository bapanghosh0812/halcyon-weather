import type { Dict } from '../en.ts';
import { ai } from './ta/ai.ts';
import { core } from './ta/core.ts';
import { help } from './ta/help.ts';
import { more } from './ta/more.ts';
import { screens } from './ta/screens.ts';

/** தமிழ் */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
