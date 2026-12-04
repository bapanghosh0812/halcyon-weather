import type { Dict } from '../en.ts';
import { ai } from './pa/ai.ts';
import { core } from './pa/core.ts';
import { help } from './pa/help.ts';
import { more } from './pa/more.ts';
import { screens } from './pa/screens.ts';

/** ਪੰਜਾਬੀ */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
