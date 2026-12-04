import type { Dict } from '../en.ts';
import { ai } from './ml/ai.ts';
import { core } from './ml/core.ts';
import { help } from './ml/help.ts';
import { more } from './ml/more.ts';
import { screens } from './ml/screens.ts';

/** മലയാളം */
const words: Dict = { ...core, ...screens, ...more, ...help, ...ai };
export default words;
