import type {
  AdminMemberApi,
  AdminMembershipFieldsPayload,
  AdminVisibilityFieldsPayload,
} from '../../api/types';

export type MemberRole = 'Super Admin' | 'Admin' | 'Mentor' | 'MLA' | 'Consultant';

export type AdminMembershipFormState = {
  mentoredById: string;
  mlaType: string;
  /** Subscription tier name from Rights Master (e.g. Gold, Diamond). */
  masType: string;
  billing: string;
  doj: string;
  expiryDate: string;
  opBal: string;
};

/** Minimal Rights Master fields used when picking a subscription on member forms. */
export type RightsTierOption = {
  name: string;
  billing_percent: number;
};

export type AdminVisibilityFormState = {
  branding: string;
  misTraining: string;
  adminById: string;
  remarks: string;
  certified: boolean;
  /** Name printed on reports; blank = their own name. */
  reportName: string;
  uid: string;
};

export type AdminEditFormState = AdminMembershipFormState &
  AdminVisibilityFormState & {
    status: 'Active' | 'Invited' | 'Disabled' | 'Suspended';
    role: MemberRole;
    /** Who introduced (referred) them: a member id, or '' for none. */
    introById: string;
  };

export type MentorOption = {
  id: string;
  name: string;
  role: string;
};

/** Fallback when Rights Master tiers are not loaded yet. */
export const tierBilling: Record<string, string> = {
  Copper: '50',
  Silver: '40',
  Gold: '35',
  Diamond: '30',
  Platinum: '25',
  Radium: '20',
  Ultima: '16',
};

export function billingForTier(tierName: string, tiers?: RightsTierOption[]): string {
  const fromRights = tiers?.find((t) => t.name === tierName);
  if (fromRights != null) return String(fromRights.billing_percent);
  return tierBilling[tierName] ?? tierBilling.Gold;
}

/** Strip non-digits for admin billing input (stores/shows number only, no %). */
export function parseBillingDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 3);
}

/** Billing slabs (MiDNA 2.0 chart): 50%, 40%, 35%, 30%, or a typed value below 30%. */
const BILLING_SLABS = [50, 40, 35, 30];

export function billingSlabError(value: string): string | null {
  const digits = parseBillingDigits(value);
  if (!digits) return 'Enter the billing % (50%, 40%, 35%, 30%, or a value below 30%).';
  const percent = Number(digits);
  if (BILLING_SLABS.includes(percent) || percent < 30) return null;
  return 'Billing % must be 50%, 40%, 35%, 30%, or below 30%.';
}

export function billingDigitsForForm(value: string | null | undefined, fallback: string): string {
  const digits = parseBillingDigits(value ?? '');
  return digits || fallback;
}

/** Fallback dropdown labels when Rights Master has not loaded. */
export const subscriptionTierOptions: string[] = ['Copper', 'Silver', 'Gold', 'Diamond', 'Platinum', 'Radium'];
export const brandingOptions = ['MBA', 'CBA', 'OBA'] as const;
const baseRoleOptions: MemberRole[] = ['Admin', 'Mentor', 'MLA', 'Consultant'];

/** Only a Super Admin can grant the Super Admin role; keep it listed when the member already has it. */
export function roleOptionsFor(viewerIsSuperAdmin: boolean, current?: string): MemberRole[] {
  return viewerIsSuperAdmin || current === 'Super Admin' ? ['Super Admin', ...baseRoleOptions] : baseRoleOptions;
}
export const mlaTypeOptions = ['Counsellor', 'Consultant', 'Life Coach', 'Expert'] as const;

/** MLAs and consultants always work under a mentor. */
export function roleNeedsMentor(role: string): boolean {
  return role === 'MLA' || role === 'Consultant';
}

export function memberToMembershipForm(member: AdminMemberApi): AdminMembershipFormState {
  const masType = (member.mas_type || 'Gold').trim() || 'Gold';
  return {
    mentoredById: member.mentored_by_id ? String(member.mentored_by_id) : '',
    mlaType: member.mla_type ?? '',
    masType,
    billing: billingDigitsForForm(member.billing, billingForTier(masType)),
    doj: member.doj ?? '',
    expiryDate: member.expiry_date ?? '',
    opBal: member.op_bal != null ? String(member.op_bal) : '',
  };
}

export function memberToVisibilityForm(member: AdminMemberApi): AdminVisibilityFormState {
  return {
    branding: member.branding ?? '',
    misTraining: member.mis_training ?? '',
    adminById: member.admin_by_id ? String(member.admin_by_id) : '',
    remarks: member.remarks ?? '',
    certified: member.certified ?? false,
    reportName: member.report_name ?? '',
    uid: member.uid ?? '',
  };
}

export function memberDisplayRole(member: Pick<AdminMemberApi, 'role' | 'mentee_type'>): MemberRole {
  if (member.role === 'MLA' || (member.mentee_type || '').toLowerCase() === 'mla') return 'MLA';
  if (member.role === 'Super Admin' || member.role === 'Admin' || member.role === 'Mentor') return member.role;
  return 'Consultant';
}

export function memberToEditForm(member: AdminMemberApi): AdminEditFormState {
  return {
    ...memberToMembershipForm(member),
    ...memberToVisibilityForm(member),
    role: memberDisplayRole(member),
    introById: member.intro_by_id ? String(member.intro_by_id) : '',
    status:
      member.status === 'Disabled'
        ? 'Disabled'
        : member.status === 'Suspended'
          ? 'Suspended'
          : member.status === 'Invited'
            ? 'Invited'
            : 'Active',
  };
}

export function membershipFormToPayload(form: AdminMembershipFormState): AdminMembershipFieldsPayload {
  const payload: AdminMembershipFieldsPayload = {
    mas_type: form.masType,
    billing: parseBillingDigits(form.billing) || undefined,
  };
  if (form.mentoredById) payload.mentored_by_id = Number(form.mentoredById);
  if (form.doj) payload.doj = form.doj;
  if (form.expiryDate) payload.expiry_date = form.expiryDate;
  if (form.opBal.trim()) payload.op_bal = Number(form.opBal);
  if (form.mlaType) payload.mla_type = form.mlaType;
  return payload;
}

export function editMembershipFormToPayload(form: AdminEditFormState): AdminMembershipFieldsPayload {
  return {
    ...membershipFormToPayload(form),
    role: form.role,
    intro_by_id: form.introById ? Number(form.introById) : null,
    // Mentor logins carry 'Trainer' (SLC Trainer, Platinum) or nothing (DNAi Mentor).
    mla_type: form.role === 'MLA' || form.role === 'Mentor' ? form.mlaType : '',
  };
}

export function visibilityFormToPayload(form: AdminVisibilityFormState): AdminVisibilityFieldsPayload {
  return {
    branding: form.branding.trim() || undefined,
    mis_training: form.misTraining.trim() || undefined,
    admin_by_id: form.adminById ? Number(form.adminById) : undefined,
    remarks: form.remarks.trim() || undefined,
    certified: form.certified,
    // Sent even when blank so clearing it goes back to their own name.
    report_name: form.reportName.trim(),
    uid: form.uid.trim(),
  };
}
