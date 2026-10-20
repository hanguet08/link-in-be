import { randomBytes } from 'crypto';

/** URL-safe random token used in table QR links. */
export function generateQrToken(): string {
  return randomBytes(16).toString('base64url');
}

/** Human-friendly order code, e.g. 261019-K3F9QZ. */
export function generateOrderCode(date = new Date()): string {
  const yymmdd = date.toISOString().slice(2, 10).replace(/-/g, '');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const suffix = Array.from(
    randomBytes(6),
    (b) => alphabet[b % alphabet.length],
  ).join('');
  return `${yymmdd}-${suffix}`;
}

export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
