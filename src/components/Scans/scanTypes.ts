export type ScanImage = {
  name: string;
  url: string;
  label: string;
};

export type ScanDetails = {
  clientType: string;
  referredBy: string;
  name: string;
  age: string;
  phone: string;
  gender: string;
  mrp: string;
  /** Mentor/Expert's own client price (₹1,999 to ₹4,000); billing uses the package price. */
  clientPrice?: string;
  /** The trainee picked when Ref by is Trainee. */
  referrerId?: number | null;
  /** Diamond and up: leave the price off the report. */
  hidePrice?: boolean;
};

export const STATUS_REJECTED_BY_HO = 'Rejected by H.O';

export type ScanRecordStatus =
  | typeof STATUS_REJECTED_BY_HO
  | 'Imported'
  | 'To be verified'
  | 'Verified'
  | 'Consent to be verified'
  | 'QC checked'
  | 'Exported'
  | 'Saved'
  | 'Draft'
  | 'Processing';

export type ScanRecord = {
  id: string;
  scanId: string;
  fileName: string;
  fileUrl?: string;
  size: string;
  uploadedAt: string;
  exportedAt?: string;
  status: ScanRecordStatus;
  details: ScanDetails;
  detailsSaved: boolean;
  exported: boolean;
  printsDownloaded?: boolean;
  images?: ScanImage[];
  /** Trainee who uploaded on the mentor's behalf */
  uploadedBy?: string;
  duplicateOf?: string;
};
