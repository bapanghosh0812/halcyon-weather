import type { Dict } from '../en.ts';
import { ai } from './or/ai.ts';
import { core } from './or/core.ts';
import { help } from './or/help.ts';
import { more } from './or/more.ts';
import { screens } from './or/screens.ts';

/** ଓଡ଼ିଆ */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
