import type { HoScan } from '../../api/types';

export type HoSectionId = 'preprocess' | 'process' | 'review' | 'download' | 'report';

export type HoScanRecord = {
  id: string;
  numericId: number;
  section: HoSectionId;
  scanId: string;
  name: string;
  gender?: string;
  age?: string;
  phone?: string;
  scanBy: string;
  reportType: string;
  cost: string;
  images: number;
  processedBy: string;
  processedById?: number;
  mainPattern?: string;
  subPattern?: string;
  urc?: number;
  rrc?: number;
  lfo?: number;
  finger?: string;
  status: string;
  flaggedX?: boolean;
  /** Customer Waiting (urgent), ticked at upload. */
  cw?: boolean;
  processPercent?: number;
  billingPercent?: number;
  reportDebitAmount?: string;
  reportBilled?: boolean;
  hasReportFile?: boolean;
  reportFileName?: string;
  /** Package upgraded at the Upload stage — the report must be regenerated on this plan. */
  upgradedToPlan?: string;
  pendingTopup?: string;
};

export function hoScanToRecord(scan: HoScan): HoScanRecord {
  return {
    id: String(scan.id),
    numericId: scan.id,
    section: scan.section as HoSectionId,
    scanId: scan.scan_code,
    name: scan.name,
    gender: scan.gender || undefined,
    age: scan.age || undefined,
    phone: scan.phone || undefined,
    scanBy: scan.scan_by,
    reportType: scan.report_type,
    cost: scan.cost,
    images: scan.images,
    processedBy: scan.processed_by,
    processedById: scan.processed_by_id ?? undefined,
    mainPattern: scan.main_pattern ?? undefined,
    subPattern: scan.sub_pattern ?? undefined,
    urc: scan.urc ?? undefined,
    rrc: scan.rrc ?? undefined,
    lfo: scan.lfo ?? undefined,
    finger: scan.finger ?? undefined,
    status: scan.status,
    flaggedX: scan.flagged_x,
    cw: Boolean(scan.cw),
    processPercent: scan.process_percent ?? undefined,
    billingPercent: scan.billing_percent ?? undefined,
    reportDebitAmount: scan.report_debit_amount ?? undefined,
    reportBilled: scan.report_billed ?? undefined,
    hasReportFile: scan.has_report_file ?? false,
    reportFileName: scan.report_file_name ?? '',
    upgradedToPlan: scan.upgraded_to_plan ?? undefined,
    pendingTopup: scan.pending_topup ?? undefined,
  };
}

export function hoScanListToRecords(scans: HoScan[]): HoScanRecord[] {
  return scans.map(hoScanToRecord);
}
