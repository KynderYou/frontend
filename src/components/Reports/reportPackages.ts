/** GBP report packages for the processing pipeline. */

export type ReportPlan = 'GBPAdult' | 'GBPBasic' | 'GBPA Plus' | 'GBPB Plus';

export type ReportPackage = {
  id: ReportPlan;
  price: number;
  pages: number;
  mrp: string;
};

export const REPORT_PACKAGES: readonly ReportPackage[] = [
  { id: 'GBPAdult', price: 2000, pages: 4, mrp: '₹2,000' },
  { id: 'GBPBasic', price: 2500, pages: 5, mrp: '₹2,500' },
  { id: 'GBPA Plus', price: 3000, pages: 6, mrp: '₹3,000' },
  { id: 'GBPB Plus', price: 4000, pages: 8, mrp: '₹4,000' },
] as const;

export const DEFAULT_REPORT_PLAN: ReportPlan = 'GBPAdult';

const LEGACY_PLAN_MAP: Record<string, ReportPlan> = {
  Standard: 'GBPAdult',
  Premium: 'GBPB Plus',
};

export function normalizeReportPlan(raw: string | null | undefined): ReportPlan {
  const value = (raw || '').trim();
  const match = REPORT_PACKAGES.find((pkg) => pkg.id === value);
  if (match) return match.id;
  return LEGACY_PLAN_MAP[value] ?? DEFAULT_REPORT_PLAN;
}

export function packageForPlan(raw: string | null | undefined): ReportPackage {
  const id = normalizeReportPlan(raw);
  return REPORT_PACKAGES.find((pkg) => pkg.id === id) ?? REPORT_PACKAGES[0];
}

type MemberLike = { role?: string; mentee_type?: string | null; mla_type?: string | null } | null | undefined;

/** Consultant, Life Coach, Expert or Mentor ('' for admins). */
export function memberTypeOf(member: MemberLike): string {
  if (!member) return '';
  if (member.role === 'Mentor') return 'Mentor';
  if (member.role !== 'Trainee') return '';
  const menteeType = (member.mentee_type ?? '').toLowerCase();
  if (menteeType === 'trainee') return 'Consultant';
  return menteeType === 'mla' ? (member.mla_type ?? '').trim() : '';
}

/** Counsellors, Consultants and Life Coaches: upgrading to a Plus report raises CAS. */
export function isUploadLimitedType(memberType: string): boolean {
  return memberType === 'Counsellor' || memberType === 'Consultant' || memberType === 'Life Coach';
}

/** What an upgrade adds to report billing: the uploader's billing % of the price difference. */
export function upgradeBilledAmount(delta: number, billingPercent: number): number {
  if (delta <= 0 || billingPercent <= 0) return 0;
  return Math.round(delta * billingPercent) / 100;
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

/** Download cap from /me: own level plus the one above (MiDNA 2.0). null = no cap, 0 = Copper (no downloads). */
export function canDownloadPrice(max: number | null | undefined, price: number): boolean {
  return max == null || (max > 0 && price <= max);
}

export function downloadBlockedTitle(max: number | null | undefined, price: number): string {
  if (max === 0) return 'Copper subscribers cannot download reports · request CAS from your trainer';
  return `Your subscription downloads reports up to ₹${(max ?? 0).toLocaleString('en-IN')} · this scan is ${formatPrice(price)}`;
}

/** Upgrades go to one of these prices (Update 15 Dec 2026). */
export const UPGRADE_PRICES = [3000, 4000, 5000] as const;

export function formatPrice(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function priceOf(mrp: string | null | undefined): number {
  const digits = (mrp || '').replace(/[^\d.]/g, '');
  return digits ? Number(digits) : 0;
}

export function upgradePricesAbove(mrp: string | null | undefined): number[] {
  const current = priceOf(mrp);
  return UPGRADE_PRICES.filter((price) => price > current);
}
