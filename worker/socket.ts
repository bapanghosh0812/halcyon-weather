import { connect } from 'cloudflare:sockets';
import type { SocketOpener } from '../server/smtp.ts';

/** A TLS connection to the mail server through Cloudflare's TCP sockets. */
export const openSocket: SocketOpener = async (host, port) => {
  const socket = connect({ hostname: host, port }, { secureTransport: 'on', allowHalfOpen: false });
  await socket.opened;
  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  return {
    read: async () => {
      const { done, value } = await reader.read();
      return done ? null : value;
    },
    write: (data) => writer.write(data),
    close: () => {
      void socket.close().catch(() => undefined);
    },
  };
};
