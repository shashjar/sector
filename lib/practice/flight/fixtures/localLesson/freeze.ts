// Only the authored data and the loader's validated, detached copy reach here.
export type Immutable<T> = { readonly [K in keyof T]: Immutable<T[K]> };

export function freeze<const T>(value: T): Immutable<T> {
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value as Immutable<T>;
}
