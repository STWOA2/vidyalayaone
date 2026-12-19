import { normalizeEmiratesId, normalizeUaeMobile } from '../validations/uae';

// Records saved before the UAE checks may hold an Indian phone number or no Emirates ID. On update, a value
// that is the same as the stored one is kept as it is; only a new or changed value must be a valid UAE mobile
// or Emirates ID (and is stored in its standard form).

export interface FieldIssue {
  path: string[];
  message: string;
}

const MOBILE_MESSAGE = 'Enter a valid UAE mobile number, e.g. +971 50 123 4567 or 050 123 4567';
const EMIRATES_ID_MESSAGE = 'Enter a valid Emirates ID (784-YYYY-NNNNNNN-C)';

const compact = (v: string) => v.replace(/[\s()-]/g, '');

type Kind = 'mobile' | 'emiratesId';

/**
 * Returns the value to store: undefined when nothing was sent (leave as is), the stored value when unchanged,
 * otherwise the normalised new value. Adds an issue when a changed value is invalid.
 */
export function checkChangedValue(
  sent: string | undefined | null,
  stored: string | undefined | null,
  kind: Kind,
  path: string[],
  issues: FieldIssue[],
): string | undefined {
  if (sent === undefined || sent === null || sent.trim() === '') return undefined;
  if (stored && compact(sent) === compact(stored)) return stored;

  const normalized = kind === 'mobile' ? normalizeUaeMobile(sent) : normalizeEmiratesId(sent);
  if (normalized === null) {
    issues.push({ path, message: kind === 'mobile' ? MOBILE_MESSAGE : EMIRATES_ID_MESSAGE });
    return undefined;
  }
  return normalized;
}

interface StoredGuardianLink {
  relation: string | null;
  guardian: { phone: string | null; emiratesId: string | null };
}

export function findGuardian(links: StoredGuardianLink[], relation: string | undefined) {
  if (!relation) return undefined;
  return links.find((l) => l.relation?.toLowerCase() === relation.toLowerCase())?.guardian;
}
