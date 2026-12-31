import { createWorker } from './app.ts';
import { openSocket } from './socket.ts';

export default createWorker(openSocket);
