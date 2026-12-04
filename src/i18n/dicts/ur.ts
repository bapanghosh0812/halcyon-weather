import type { Dict } from '../en.ts';
import { ai } from './ur/ai.ts';
import { core } from './ur/core.ts';
import { help } from './ur/help.ts';
import { more } from './ur/more.ts';
import { screens } from './ur/screens.ts';

/** اردو */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
