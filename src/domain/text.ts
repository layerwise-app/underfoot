/** Everything people type is plain text. Scripts, tags, and control
 * characters go before it is saved; React escapes what is left. */
export function cleanText(value: unknown, max = 2000): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(/<(script|style|iframe|object|svg)\b[\s\S]*?(<\/\1\s*>|$)/gi, '')
    .replace(/<\/?[a-z!][^>]*>/gi, '')
    .replace(/<\/?[a-z!][^>]*$/gi, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .slice(0, max);
}

export const cleanLine = (value: unknown, max = 160) =>
  cleanText(value, max * 2).replace(/\s+/g, ' ').slice(0, max);

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** The donation page, but only when it is a plain https address. */
export function donationLink(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** JSON for a <script> tag that can't close the tag. */
export const safeJson = (value: unknown) =>
  JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
