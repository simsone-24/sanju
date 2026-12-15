const MIN_INTERNATIONAL_DIGITS = 11;
const MAX_INTERNATIONAL_DIGITS = 15;
const LOCAL_NUMBER_DIGITS = 10;

/**
 * A number in the digits-only international form WhatsApp expects (no "+", spaces or dashes), or
 * null when the stored value cannot be one.
 *
 * Numbers are saved the way staff typed them, so three shapes are handled: already international
 * ("+91 98765 43210", "0091…", "91987…"), local with a trunk zero ("098765 43210"), and a bare
 * 10-digit local number, which gets the company's default country code.
 */
export function normalizePhone(raw: string | null | undefined, defaultCountryCode: string): string | null {
  if (!raw) return null;

  const international = raw.trim().startsWith('+');
  let digits = raw.replace(/\D/g, '');
  if (!digits) return null;

  if (!international) {
    if (digits.startsWith('00')) {
      digits = digits.slice(2);
    } else {
      digits = digits.replace(/^0+/, '');
      if (digits.length === LOCAL_NUMBER_DIGITS) digits = `${defaultCountryCode}${digits}`;
    }
  }

  return digits.length >= MIN_INTERNATIONAL_DIGITS && digits.length <= MAX_INTERNATIONAL_DIGITS ? digits : null;
}

/** The first candidate that normalises to a usable number — WhatsApp number first, then mobile. */
export function pickPhone(candidates: (string | null | undefined)[], defaultCountryCode: string): string | null {
  for (const candidate of candidates) {
    const normalized = normalizePhone(candidate, defaultCountryCode);
    if (normalized) return normalized;
  }
  return null;
}
