import type { Dict } from '../en.ts';
import { ai } from './te/ai.ts';
import { core } from './te/core.ts';
import { help } from './te/help.ts';
import { more } from './te/more.ts';
import { screens } from './te/screens.ts';

/** తెలుగు */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
