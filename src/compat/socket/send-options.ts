/// The four `send` options `ws` reads, resolved once per call. A value of the wrong runtime
/// type falls back to the default rather than being coerced, which is what `ws` does.

export type SendOptions = {
  readonly binary?: boolean;
  readonly fin?: boolean;
  readonly compress?: boolean;
  readonly mask?: boolean;
};

/// Any non-null object carries the four optional keys; callers rule out callables first.
export function isOptionsObject<Options>(value: Options): value is Options & SendOptions {
  return value !== null && Object(value) === value;
}

export function booleanOption(value: boolean | undefined, fallback: boolean): boolean {
  if (value === true || value === false) return value;

  return fallback;
}
