// The few Cloudflare Workers runtime types the Worker uses (the full set lives in @cloudflare/workers-types).

declare module 'cloudflare:sockets' {
  interface SocketOptions {
    secureTransport?: 'off' | 'on' | 'starttls';
    allowHalfOpen?: boolean;
  }
  interface Socket {
    readonly readable: ReadableStream<Uint8Array>;
    readonly writable: WritableStream<Uint8Array>;
    readonly opened: Promise<unknown>;
    readonly closed: Promise<void>;
    close(): Promise<void>;
  }
  export function connect(address: { hostname: string; port: number }, options?: SocketOptions): Socket;
}

interface CacheStorage {
  readonly default: Cache;
}
