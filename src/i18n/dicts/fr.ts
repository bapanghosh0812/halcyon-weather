import type { Dict } from '../en.ts';
import { ai } from './fr/ai.ts';
import { core } from './fr/core.ts';
import { help } from './fr/help.ts';
import { more } from './fr/more.ts';
import { screens } from './fr/screens.ts';

/** Français */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
