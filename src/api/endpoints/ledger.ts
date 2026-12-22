import { apiClient, apiUpload } from '../client';
import type { LedgerData } from '../types';

/** GET /api/ledger/me */
export async function getMyLedger(
  signal?: AbortSignal,
  range: { start?: string; end?: string; adminId?: number; memberId?: number } = {},
): Promise<LedgerData> {
  const params = new URLSearchParams();
  if (range.start) params.set('start', range.start);
  if (range.adminId) params.set('admin_id', String(range.adminId));
  if (range.memberId) params.set('member_id', String(range.memberId));
  if (range.end) params.set('end', range.end);
  const query = params.toString();
  return apiClient<LedgerData>(`/api/ledger/me${query ? `?${query}` : ''}`, { signal });
}

/** POST /api/ledger/company/funds — Admin adds money to the shared company ledger */
export async function addCompanyFunds(amount: string, adminId?: number): Promise<LedgerData> {
  return apiClient<LedgerData>('/api/ledger/company/funds', { method: 'POST', body: { amount, admin_id: adminId } });
}

/** PUT /api/ledger/opening-balance — Super Admin sets a member's opening balance as on 1 Jan (negative = dues) */
export async function setOpeningBalance(memberId: number, amount: number): Promise<LedgerData> {
  return apiClient<LedgerData>('/api/ledger/opening-balance', { method: 'PUT', body: { member_id: memberId, amount } });
}

export type CompanyEntryKind = 'receipt' | 'expense';

/** POST /api/ledger/company/entries — Admin records a receipt or expense on the company ledger */
export async function addCompanyEntry(
  kind: CompanyEntryKind,
  title: string,
  amount: string,
  adminId?: number,
): Promise<LedgerData> {
  return apiClient<LedgerData>('/api/ledger/company/entries', { method: 'POST', body: { kind, title, amount, admin_id: adminId } });
}

/** POST /api/ledger/topup */
export async function submitLedgerTopUp(amount: string, proof: File): Promise<LedgerData> {
  const formData = new FormData();
  formData.append('amount', amount);
  formData.append('proof', proof);
  return apiUpload<LedgerData>('/api/ledger/topup', formData);
}

export type SubscriptionLevel = { level: number; name: string; amount: string; billing: string };
export type SubscriptionState = {
  current: (SubscriptionLevel & { expires_on: string }) | null;
  next: SubscriptionLevel | null;
  pending: (SubscriptionLevel & { submitted_on: string }) | null;
};

/** GET /api/ledger/subscription */
export async function getSubscription(signal?: AbortSignal): Promise<SubscriptionState> {
  return apiClient<SubscriptionState>('/api/ledger/subscription', { signal });
}

/** POST /api/ledger/subscription — the next level's payment proof; an admin approves it */
export async function submitSubscription(proof: File): Promise<SubscriptionState> {
  const formData = new FormData();
  formData.append('proof', proof);
  return apiUpload<SubscriptionState>('/api/ledger/subscription', formData);
}

/** POST /api/ledger/credit-funds — Admin / Super Admin credits someone in their network from their own ledger */
export async function creditFunds(
  memberId: number,
  amount: string,
  note: string,
  destination: 'ledger' | 'wallet',
): Promise<LedgerData> {
  return apiClient<LedgerData>('/api/ledger/credit-funds', {
    method: 'POST',
    body: { member_id: memberId, amount, note, destination },
  });
}
