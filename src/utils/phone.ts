/**
 * Strips all non-numeric characters and enforces a hard 10-digit maximum.
 */
export function sanitizePhoneInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 10);
}

/**
 * Validates that the phone string consists strictly of exactly 10 numeric digits.
 */
export function isStrictTenDigitPhone(value: string): boolean {
  return /^\d{10}$/.test(value.trim());
}
