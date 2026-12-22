import type { ScanDetails } from '../Scans/scanTypes';
import { normalizeReportPlan, type ReportPlan } from './reportPackages';

export type { ReportPlan };

export type CabFeedbackStatus = 'Pending' | 'Approved' | 'Rejected';

export type ReportCabFeedback = {
  rating: number;
  comments: string;
  audioUrl: string | null;
  status: CabFeedbackStatus;
  submittedAt: string;
};

export type ReportRecord = {
  id: string;
  numericId: number;
  scanId: string;
  reportName: string;
  size: string;
  generatedAt: string;
  /** Same status labels as Scans HO workflow (e.g. Processing, Uploaded, DDS Done). */
  status: string;
  plan: ReportPlan;
  details: ScanDetails;
  cabFeedback?: ReportCabFeedback;
  ownerId: number;
  ownerName?: string;
  /** Only MLA-owned scans get CAS.*/
  cabEligible: boolean;
  /** Mentor uploaded it for a trainee (no account), so there is no CAS. */
  uploadedForTrainee?: boolean;
  reportFileUrl?: string | null;
  flaggedX?: boolean;
  /** When CAS was requested (voice note or automatically on an X-report upgrade). */
  cabRequestedAt?: string;
  /** Mentee's recorded voice note asking the mentor for CAS inputs. */
  cabRequestAudioUrl?: string;
  /** The mentor's (or an admin's) CAS voice note back, played beside Download. */
  casMentorAudioUrl?: string;
  /** Uploader's billing %, applied to the package price difference on upgrade. */
  billingPercent: number;
  /** X report on a package ≤ ₹2,500: this viewer must upgrade or exempt before downloading. */
  casUpgradeRequired?: boolean;
  casExempted?: boolean;
  /** 5% of MRP, debited from the wallet on exemption. */
  casExemptionAmount?: string;
};

export { normalizeReportPlan };
