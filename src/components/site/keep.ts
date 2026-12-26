/** Small notes in the visitor's own browser: a half-filled form, and the
 * private link of a request, so sending it again changes the first one. */
export const keep = {
  read<T>(key: string): T | null {
    try {
      return JSON.parse(localStorage.getItem(`underfoot.${key}`) ?? 'null') as T | null;
    } catch {
      return null;
    }
  },
  write(key: string, value: unknown): boolean {
    try {
      localStorage.setItem(`underfoot.${key}`, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
  drop(key: string) {
    try {
      localStorage.removeItem(`underfoot.${key}`);
    } catch {
      // Nothing to do.
    }
  }
};
export const tokenIn = (to: string) => /^\/(?:request|shifts)\/([\w-]{22})/.exec(to)?.[1] ?? null;
