/**
 * The animation engine (springs, drag for sheets, exit animations), loaded
 * right after the first paint instead of with it: on a slow connection the
 * forecast shows sooner, and motion joins a moment later.
 */
import { domMax } from 'motion/react';

export default domMax;
