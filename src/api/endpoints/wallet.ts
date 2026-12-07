import { apiClient } from '../client';
import type { WalletData } from '../types';

/** GET /api/wallet/me — own wallet, or a managed member's with memberId */
export async function getWallet(signal?: AbortSignal, memberId?: number): Promise<WalletData> {
  const query = memberId ? `?member_id=${memberId}` : '';
  return apiClient<WalletData>(`/api/wallet/me${query}`, { signal });
}

/** POST /api/wallet/entries — mentor (own mentees) or admin (everyone) credits/debits a wallet */
export async function postWalletEntry(input: {
  memberId: number;
  kind: 'credit' | 'debit';
  amount: string;
  narration: string;
}): Promise<WalletData> {
  return apiClient<WalletData>('/api/wallet/entries', {
    method: 'POST',
    body: { member_id: input.memberId, kind: input.kind, amount: input.amount, narration: input.narration },
  });
}

/** POST /api/wallet/transfer — one way: My Wallet → My Ledger */
export async function transferWalletToLedger(amount: string): Promise<WalletData> {
  return apiClient<WalletData>('/api/wallet/transfer', { method: 'POST', body: { amount } });
}
