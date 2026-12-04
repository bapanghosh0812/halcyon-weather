import type { Dict } from '../en.ts';
import { ai } from './fa/ai.ts';
import { core } from './fa/core.ts';
import { help } from './fa/help.ts';
import { more } from './fa/more.ts';
import { screens } from './fa/screens.ts';

/** فارسی */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
