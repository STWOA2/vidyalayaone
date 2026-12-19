import { z } from 'zod';

// UAE mobile numbers: 9 digits starting 50/52/54/55/56/58, written as +9715XXXXXXXX, 009715..., 9715... or 05XXXXXXXX.
const UAE_MOBILE = /^(?:\+971|00971|971|0)?(5[024568]\d{7})$/;

export function normalizeUaeMobile(value: string): string | null {
  const match = value.replace(/[\s()-]/g, '').match(UAE_MOBILE);
  return match ? `+971${match[1]}` : null;
}

// Emirates ID: 15 digits, 784-YYYY-NNNNNNN-C. 784 is the UAE country code, YYYY the holder's birth year,
// and C a Luhn check digit over the other 14.
export function normalizeEmiratesId(value: string): string | null {
  const digits = value.replace(/[\s-]/g, '');
  if (!/^784\d{12}$/.test(digits)) return null;

  const year = Number(digits.slice(3, 7));
  if (year < 1900 || year > new Date().getFullYear()) return null;

  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  if (sum % 10 !== 0) return null;

  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 14)}-${digits.slice(14)}`;
}

const blankToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v);

// Accepts any of the written forms and stores +9715XXXXXXXX.
export const uaeMobileSchema = z
  .string({ error: 'Mobile number is required' })
  .refine((v) => normalizeUaeMobile(v) !== null, 'Enter a valid UAE mobile number, e.g. +971 50 123 4567 or 050 123 4567')
  .transform((v) => normalizeUaeMobile(v)!);

export const optionalUaeMobileSchema = z.preprocess(blankToUndefined, uaeMobileSchema.optional());

// Accepts the ID with or without dashes and stores 784-YYYY-NNNNNNN-C.
export const emiratesIdSchema = z
  .string({ error: 'Emirates ID is required' })
  .refine((v) => normalizeEmiratesId(v) !== null, 'Enter a valid Emirates ID (784-YYYY-NNNNNNN-C)')
  .transform((v) => normalizeEmiratesId(v)!);

export const optionalEmiratesIdSchema = z.preprocess(blankToUndefined, emiratesIdSchema.optional());

// UAE landlines: area code 2/3/4/6/7/9 + 7 digits (e.g. 02 123 4567, +971 4 123 4567). A work phone may be either.
const UAE_LANDLINE = /^(?:\+971|00971|971|0)?([234679]\d{7})$/;

export function normalizeUaePhone(value: string): string | null {
  const mobile = normalizeUaeMobile(value);
  if (mobile) return mobile;
  const match = value.replace(/[\s()-]/g, '').match(UAE_LANDLINE);
  return match ? `+971${match[1]}` : null;
}

// Residence visa file number: emirate code / year issued / serial, e.g. 201/2023/1234567.
export function normalizeResidenceVisaNumber(value: string): string | null {
  const match = value.trim().match(/^([1-7]\d{2})[\s/-]*(\d{4})[\s/-]*(\d{7})$/);
  if (!match) return null;
  const year = Number(match[2]);
  if (year < 1971 || year > new Date().getFullYear() + 1) return null;
  return `${match[1]}/${match[2]}/${match[3]}`;
}

export const optionalUaePhoneSchema = z.preprocess(
  blankToUndefined,
  z
    .string()
    .refine((v) => normalizeUaePhone(v) !== null, 'Enter a valid UAE phone number, e.g. 02 123 4567 or 050 123 4567')
    .transform((v) => normalizeUaePhone(v)!)
    .optional(),
);

export const optionalResidenceVisaSchema = z.preprocess(
  blankToUndefined,
  z
    .string()
    .refine((v) => normalizeResidenceVisaNumber(v) !== null, 'Enter a valid residence visa number (e.g. 201/2023/1234567)')
    .transform((v) => normalizeResidenceVisaNumber(v)!)
    .optional(),
);

// A date given as YYYY-MM-DD or a full ISO timestamp.
export const optionalDateSchema = z.preprocess(
  blankToUndefined,
  z
    .string()
    .refine((v) => !Number.isNaN(new Date(v).getTime()) && /^\d{4}-\d{2}-\d{2}/.test(v), 'Enter a valid date (YYYY-MM-DD)')
    .optional(),
);
