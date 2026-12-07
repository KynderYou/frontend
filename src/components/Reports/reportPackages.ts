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

export function packageForMrp(mrp: string | null | undefined): ReportPackage {
  const digits = (mrp || '').replace(/[^\d.]/g, '');
  const amount = digits ? Number(digits) : NaN;
  if (!Number.isFinite(amount)) return REPORT_PACKAGES[0];
  return REPORT_PACKAGES.find((pkg) => pkg.price === amount) ?? REPORT_PACKAGES[0];
}

/** Consultants and Life Coaches upload on the ₹2,000 or ₹2,500 report only (upgrades are open). */
const UPLOAD_MAX_PRICE = 2500;
/** Mentors and Experts may type their own client price; billing stays on the report's list price. */
export const CLIENT_PRICE_MIN = 1999;
export const CLIENT_PRICE_MAX = 4000;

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

/** Reports this member type may choose on upload. */
export function allowedPackages(memberType = ''): ReportPackage[] {
  return isUploadLimitedType(memberType)
    ? REPORT_PACKAGES.filter((pkg) => pkg.price <= UPLOAD_MAX_PRICE)
    : [...REPORT_PACKAGES];
}

/** Consultants and Life Coaches: upload limited to ₹2,500, and upgrading to a Plus report raises CAS. */
export function isUploadLimitedType(memberType: string): boolean {
  return memberType === 'Consultant' || memberType === 'Life Coach';
}

export function isPlusPackage(plan: string | null | undefined): boolean {
  return packageForPlan(plan).price > UPLOAD_MAX_PRICE;
}

export function canSetClientPrice(memberType: string): boolean {
  return memberType === 'Mentor' || memberType === 'Expert';
}

export function higherPackages(currentPlan: string | null | undefined): ReportPackage[] {
  const current = packageForPlan(currentPlan);
  return REPORT_PACKAGES.filter((pkg) => pkg.price > current.price);
}

export function isTopPackage(plan: string | null | undefined): boolean {
  return packageForPlan(plan).id === REPORT_PACKAGES[REPORT_PACKAGES.length - 1].id;
}

export function upgradeDelta(currentPlan: string | null | undefined, targetPlan: ReportPlan): number {
  const current = packageForPlan(currentPlan);
  const target = packageForPlan(targetPlan);
  return Math.max(0, target.price - current.price);
}

/** What an upgrade adds to report billing: the uploader's billing % of the price difference. */
export function upgradeBilledAmount(delta: number, billingPercent: number): number {
  if (delta <= 0 || billingPercent <= 0) return 0;
  return Math.round(delta * billingPercent) / 100;
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

/** Highest report price each MLA type may download. Mentors/admins are unaffected. */
export const MLA_DOWNLOAD_MAX_PRICE: Record<string, number> = {
  Consultant: 4000,
  'Life Coach': 4000,
  Expert: 4000,
};

export function mlaDownloadMaxPrice(mlaType: string | null | undefined): number | null {
  const key = (mlaType || '').trim();
  return key in MLA_DOWNLOAD_MAX_PRICE ? MLA_DOWNLOAD_MAX_PRICE[key] : null;
}

export function mlaCanDownloadPlan(mlaType: string | null | undefined, plan: string | null | undefined): boolean {
  const maxPrice = mlaDownloadMaxPrice(mlaType);
  if (maxPrice == null) return false;
  return packageForPlan(plan).price <= maxPrice;
}

export function mlaDownloadBlockedTitle(mlaType: string | null | undefined, plan: string | null | undefined): string {
  const maxPrice = mlaDownloadMaxPrice(mlaType);
  const pkg = packageForPlan(plan);
  if (maxPrice == null) {
    return 'Your MLA type is not set · ask your admin to set Consultant, Life Coach, or Expert';
  }
  return `As a ${mlaType} MLA you can download reports up to ₹${maxPrice.toLocaleString('en-IN')} only · this scan is ${pkg.mrp}`;
}
