import { asTrimmedString } from './platform.js';

export function normalizeIban(value) {
  return asTrimmedString(value).replace(/\s+/g, '').toUpperCase();
}

export function formatIban(value) {
  const iban = normalizeIban(value);
  return iban.replace(/(.{4})/g, '$1 ').trim();
}

function ibanMod97(iban) {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let expanded = '';
  for (const char of rearranged) {
    const code = char.charCodeAt(0);
    if (code >= 65 && code <= 90) expanded += String(code - 55);
    else expanded += char;
  }
  let remainder = 0;
  for (const digit of expanded) {
    remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder;
}

export function isValidSwissIban(value) {
  const iban = normalizeIban(value);
  if (!/^(CH|LI)[0-9]{2}[0-9A-Z]{17}$/.test(iban)) return false;
  if (iban.length !== 21) return false;
  return ibanMod97(iban) === 1;
}

export function assertPartnerIban(value) {
  const iban = normalizeIban(value);
  if (!iban) return { ok: false, error: 'Swiss IBAN is required' };
  if (!isValidSwissIban(iban)) return { ok: false, error: 'Invalid Swiss IBAN' };
  return { ok: true, iban };
}
