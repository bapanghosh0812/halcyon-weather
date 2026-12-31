/**
 * A deliberately tiny runtime schema toolkit.
 *
 * Every byte that crosses a trust boundary (third-party APIs, localStorage,
 * the AI gateway request body) is parsed through these combinators, so the
 * rest of the codebase can rely on fully-typed, sanitised values. Keeping it
 * dependency-free shrinks the supply-chain surface and the client bundle.
 */

export class SchemaError extends Error {
  readonly path: string;

  constructor(path: string, message: string) {
    super(`${path || 'value'}: ${message}`);
    this.name = 'SchemaError';
    this.path = path;
  }
}

export type Schema<T> = (input: unknown, path?: string) => T;
export type Infer<S> = S extends Schema<infer T> ? T : never;

// Control characters (except tab/newline) are stripped from every string to
// neutralise terminal escapes, bidi overrides and other invisible payloads. The joiners U+200C and U+200D
// stay: Persian, Indian scripts and emoji need them.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

export function cleanText(value: string, { multiline = false } = {}): string {
  const stripped = value.replace(CONTROL_CHARS, '');
  const normalised = multiline
    ? stripped.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n')
    : stripped.replace(/\s+/g, ' ');
  return normalised.trim();
}

interface StringOptions {
  min?: number;
  max: number;
  multiline?: boolean;
}

export function string({ min = 0, max, multiline = false }: StringOptions): Schema<string> {
  return (input, path = '') => {
    if (typeof input !== 'string') throw new SchemaError(path, 'expected a string');
    const value = cleanText(input, { multiline });
    if (value.length < min) throw new SchemaError(path, `must be at least ${min} characters`);
    if (value.length > max) throw new SchemaError(path, `must be at most ${max} characters`);
    return value;
  };
}

export function number({ min = -Infinity, max = Infinity } = {}): Schema<number> {
  return (input, path = '') => {
    if (typeof input !== 'number' || !Number.isFinite(input)) {
      throw new SchemaError(path, 'expected a finite number');
    }
    if (input < min || input > max) throw new SchemaError(path, `must be between ${min} and ${max}`);
    return input;
  };
}

export function integer(options: { min?: number; max?: number } = {}): Schema<number> {
  const base = number(options);
  return (input, path = '') => {
    const value = base(input, path);
    if (!Number.isInteger(value)) throw new SchemaError(path, 'expected an integer');
    return value;
  };
}

export const boolean: Schema<boolean> = (input, path = '') => {
  if (typeof input !== 'boolean') throw new SchemaError(path, 'expected a boolean');
  return input;
};

export function literal<const T extends readonly (string | number)[]>(...values: T): Schema<T[number]> {
  return (input, path = '') => {
    if (!values.includes(input as T[number])) {
      throw new SchemaError(path, `expected one of ${values.join(', ')}`);
    }
    return input as T[number];
  };
}

export function array<T>(item: Schema<T>, { min = 0, max }: { min?: number; max: number }): Schema<T[]> {
  return (input, path = '') => {
    if (!Array.isArray(input)) throw new SchemaError(path, 'expected an array');
    if (input.length < min) throw new SchemaError(path, `needs at least ${min} items`);
    if (input.length > max) throw new SchemaError(path, `allows at most ${max} items`);
    return input.map((value, index) => item(value, `${path}[${index}]`));
  };
}

/** Numeric series from weather APIs: `null` gaps are allowed and preserved. */
export function numberSeries({ max }: { max: number }): Schema<(number | null)[]> {
  return (input, path = '') => {
    if (!Array.isArray(input)) throw new SchemaError(path, 'expected an array');
    if (input.length > max) throw new SchemaError(path, `allows at most ${max} items`);
    return input.map((value, index) => {
      if (value === null) return null;
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new SchemaError(`${path}[${index}]`, 'expected a number or null');
      }
      return value;
    });
  };
}

export function optional<T>(schema: Schema<T>): Schema<T | undefined> {
  return (input, path) => (input === undefined || input === null ? undefined : schema(input, path));
}

export function nullable<T>(schema: Schema<T>): Schema<T | null> {
  return (input, path) => (input === null || input === undefined ? null : schema(input, path));
}

type Shape = Record<string, Schema<unknown>>;
type Simplify<T> = { [K in keyof T]: T[K] } & {};
type OptionalKeys<S extends Shape> = { [K in keyof S]: undefined extends Infer<S[K]> ? K : never }[keyof S];
type RequiredKeys<S extends Shape> = Exclude<keyof S, OptionalKeys<S>>;
type ObjectOf<S extends Shape> = Simplify<
  { [K in RequiredKeys<S>]: Infer<S[K]> } & { [K in OptionalKeys<S>]?: Infer<S[K]> }
>;

/**
 * Parses a plain object. Unknown keys are dropped (never copied through),
 * which also blocks prototype-pollution payloads such as `__proto__`.
 */
export function object<S extends Shape>(shape: S): Schema<ObjectOf<S>> {
  return (input, path = '') => {
    if (typeof input !== 'object' || input === null || Array.isArray(input)) {
      throw new SchemaError(path, 'expected an object');
    }
    const source = input as Record<string, unknown>;
    const output = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(shape)) {
      const schema = shape[key] as Schema<unknown>;
      const value = Object.prototype.hasOwnProperty.call(source, key) ? source[key] : undefined;
      const parsed = schema(value, path ? `${path}.${key}` : key);
      // Absent optional fields stay absent, so merging into defaults never blanks them.
      if (parsed !== undefined) output[key] = parsed;
    }
    return output as ObjectOf<S>;
  };
}

export function safeParse<T>(schema: Schema<T>, input: unknown): { ok: true; value: T } | { ok: false; error: string } {
  try {
    return { ok: true, value: schema(input) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'invalid value' };
  }
}
