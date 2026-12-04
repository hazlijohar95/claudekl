/**
 * A server function's input, as its `validator`. The type is what callers
 * must send; the function itself receives `unknown`, so it cannot use the
 * input without parsing it first. Anyone can call a server function directly.
 */
export const wire =
  <T>() =>
  (raw: T): unknown =>
    raw;
