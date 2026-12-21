/// Primitive strings only: objects and boxed strings are refused without coercion side effects.
export function isStringValue(value: unknown): value is string {
  if (value === null || value === undefined || Object(value) === value) return false;

  return String(value) === value;
}

/// Primitive numbers only, including `Infinity` and `NaN`; boxed values and coercible strings are refused.
export function isNumberValue(value: unknown): value is number {
  return Number.isFinite(value) || Number.isNaN(value) || value === Infinity || value === -Infinity;
}
