export declare const KV_ID: string;
export declare const D1_ID: string;
export declare const RATE_LIMITS: { name: string; namespace_id: string; simple: { limit: number; period: 10 | 60 } }[];
export declare const CRONS: string[];
export declare const WORKER_ROUTES: string[];
export declare function workerConfig(options?: { d1?: string }): Record<string, unknown>;
export declare function statusFile(env: Record<string, string | undefined>): { ai: boolean; report: boolean; notify: boolean; vapidPublicKey?: string } | null;
export declare function writeConfig(): void;
