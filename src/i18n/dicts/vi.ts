import type { Dict } from '../en.ts';
import { ai } from './vi/ai.ts';
import { core } from './vi/core.ts';
import { help } from './vi/help.ts';
import { more } from './vi/more.ts';
import { screens } from './vi/screens.ts';

/** Tiếng Việt */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
