import { connect } from 'node:tls';
import type { SocketOpener } from '../server/smtp.ts';

/** Local development: the mail server connection through Node's TLS (the Worker uses Cloudflare's sockets). */
export const openNodeSocket: SocketOpener = (host, port) =>
  new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let waiting: ((chunk: Uint8Array | null) => void) | null = null;
    let ended = false;
    const socket = connect({ host, port, servername: host, timeout: 12_000 }, () => {
      resolve({
        read: () =>
          new Promise((done) => {
            const next = chunks.shift();
            if (next) done(next);
            else if (ended) done(null);
            else waiting = done;
          }),
        write: (data) => new Promise((done, fail) => socket.write(data, (error) => (error ? fail(error) : done()))),
        close: () => socket.end(),
      });
    });
    const deliver = (chunk: Uint8Array | null) => {
      if (waiting) {
        const done = waiting;
        waiting = null;
        done(chunk);
      } else if (chunk) chunks.push(chunk);
    };
    socket.on('data', (data: Buffer) => deliver(new Uint8Array(data)));
    socket.on('end', () => {
      ended = true;
      deliver(null);
    });
    socket.on('timeout', () => socket.destroy(new Error('timeout')));
    socket.on('error', (error) => {
      ended = true;
      deliver(null);
      reject(error);
    });
  });
