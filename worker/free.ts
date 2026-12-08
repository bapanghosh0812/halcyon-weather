import { createWorker } from './app.ts';
import { openSocket } from './socket.ts';

/** The Free-plan build: everything except the weather pages, which open the app at that place instead. */
export default createWorker(null, openSocket);
