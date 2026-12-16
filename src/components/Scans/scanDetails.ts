import type { ScanDetails } from './scanTypes';

export const CLIENT_TYPE_INDIVIDUAL = 'Individual';
export const CLIENT_TYPE_FAMILY = 'Family';

export const clientTypeOptions = [CLIENT_TYPE_INDIVIDUAL, CLIENT_TYPE_FAMILY] as const;
export const BASE_REFERRED_BY = ['SELF', 'TRAINEE', 'KYL'] as const;
export const REFERRED_BY_LABELS: Record<string, string> = { SELF: 'Self', TRAINEE: 'Trainee', KYL: 'KY Lead' };
/** Ref by Trainee: pick the trainee from the uploader's list. */
export const REF_TRAINEE = 'TRAINEE';
export const genderOptions = ['Male', 'Female', 'Other'] as const;

export function normalizeClientType(value: string): string {
  const raw = value.trim();
  if (!raw) return CLIENT_TYPE_INDIVIDUAL;
  const lower = raw.toLowerCase();
  if (lower === 'individual' || lower === 'personal' || lower === 'private') {
    return CLIENT_TYPE_INDIVIDUAL;
  }
  if (
    lower.startsWith('family') ||
    lower === 'institution' ||
    lower === 'bulk' ||
    lower === 'business' ||
    lower === 'corporate' ||
    lower === 'company'
  ) {
    return CLIENT_TYPE_FAMILY;
  }
  if (clientTypeOptions.includes(raw as (typeof clientTypeOptions)[number])) return raw;
  return CLIENT_TYPE_INDIVIDUAL;
}

export const MIN_AGE = 1;
export const MAX_AGE = 100;

export function isValidAge(age: string): boolean {
  const value = age.trim();
  if (!/^\d{1,3}$/.test(value)) return false;
  const n = Number(value);
  return n >= MIN_AGE && n <= MAX_AGE;
}

/** Labels (as shown on the form) of the client details still missing; empty when complete. */
export function missingScanDetails(details: ScanDetails): string[] {
  const missing: string[] = [];
  if (!details.name.trim()) missing.push('Name');
  if (!isValidAge(details.age)) missing.push('Age');
  if (!details.gender.trim()) missing.push('Gender');
  if (!details.mrp.trim()) missing.push('Report Type');
  if (details.referredBy === REF_TRAINEE && !details.referrerId) missing.push('Trainee');
  return missing;
}

export function scanDetailsComplete(details: ScanDetails): boolean {
  return missingScanDetails(details).length === 0;
}
