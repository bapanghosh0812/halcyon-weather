import type { Dict } from '../en.ts';
import { ai } from './mr/ai.ts';
import { core } from './mr/core.ts';
import { help } from './mr/help.ts';
import { more } from './mr/more.ts';
import { screens } from './mr/screens.ts';

/** मराठी */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
