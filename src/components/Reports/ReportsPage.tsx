import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  authorizeReportDownload,
  deleteReport,
  getMe,
  getMyLedger,
  getMyReports,
  exemptReport,
  setReportClientPhone,
  requestCabInputs,
  upgradeReport,
} from '../../api';
import { colors, spacing, typography } from '../../styles/theme';
import { EmptyState } from '../common/EmptyState';
import { TopUpRequiredModal } from '../common/TopUpRequiredModal';
import { negativeBalanceMessage } from '../../utils/negativeBalance';
import { SkeletonReportsStats, SkeletonTableCard } from '../common/Skeleton';
import { TablePager } from '../common/TablePager';
import { useToast } from '../common/ToastProvider';
import { TrashButton } from '../common/TrashButton';
import { useClientPagination } from '../../hooks/useClientPagination';
import { NotificationButton } from '../Layout/NotificationButton';
import { ProfileAvatarButton } from '../Layout/ProfileAvatarButton';
import { CabRequestModal } from './CabRequestModal';
import { DeleteScanModal } from './DeleteScanModal';
import { downloadReportPdf } from './downloadReportPdf';
import { applyReportUpdate, reportListToRecords } from './reportApiMapper';
import { ClientPhoneModal } from './ClientPhoneModal';
import { type ReportRecord } from './reportTypes';
import {
  formatPrice,
  canDownloadPrice,
  priceOf,
  memberTypeOf,
  downloadBlockedTitle,
  packageForPlan,
  upgradePricesAbove,
} from './reportPackages';
import { useCursorTooltip } from '../../hooks/useCursorTooltip';
import { displayReportStatus, isReportReady, matchesReportStatusFilter, REPORT_STATUS_FILTERS, reportStatusStyles, type ReportStatusFilter } from '../Scans/scanStatusStyles';
import { UpgradeReportModal } from './UpgradeReportModal';
import { InfoTip } from '../common/InfoTip';
import { initials } from '../../utils/initials';
import { whatsappUrl } from '../../utils/whatsapp';
import { isTraineeLogin, useCurrentMember } from '../Auth/MemberContext';
import { isAdminRole } from '../../utils/roles';

const theme = colors.light;
const REPORTS_PAGE_SIZE = 12;

const avatarPalette = [
  { color: '#B80E66', background: '#FFF0F6' },
  { color: '#9C36B5', background: '#F8F0FC' },
  { color: '#D9480F', background: '#FFF4E6' },
  { color: '#2B8A3E', background: '#EBFBEE' },
  { color: '#0B7285', background: '#E3FAFC' },
] as const;

const statusFilters = REPORT_STATUS_FILTERS;
const FLAG_X_TIP = 'Flag X · complex scan';
type StatusFilter = ReportStatusFilter;


const MLA_VIEW_ONLY = "View only: this is your MLA's scan";

function reportMetaLine(row: ReportRecord, ready: boolean): string {
  const size = row.size && row.size !== '-' ? row.size : '';
  if (!ready) {
    return row.generatedAt ? `${row.status} since ${row.generatedAt}` : row.status;
  }
  const price = row.details.clientPrice ? `your price ${row.details.clientPrice}` : '';
  return [size, row.generatedAt, row.details.mrp || row.plan, price].filter(Boolean).join(' · ');
}

function apiErrorDetail(err: unknown, fallback: string) {
  if (err instanceof ApiError) {
    const detail =
      typeof err.body === 'object' && err.body !== null && 'detail' in err.body
        ? String((err.body as { detail: unknown }).detail)
        : err.message;
    return detail || fallback;
  }
  return fallback;
}

type ReportsPageProps = {
  onOpenMobileMenu?: () => void;
  onOpenProfile?: () => void;
  /** Scan code from a notification — filters My Reports to that report. */
  openCabForScan?: string | null;
  onCabOpened?: () => void;
  onOpenLedger?: () => void;
};

export function ReportsPage({ onOpenMobileMenu, onOpenProfile, openCabForScan, onCabOpened, onOpenLedger }: ReportsPageProps) {
  const { showSuccess, showError } = useToast();
  const [records, setRecords] = useState<ReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [layout, setLayout] = useState<'cards' | 'table'>('table');
  const flagTip = useCursorTooltip();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [upgradingRecord, setUpgradingRecord] = useState<ReportRecord | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<ReportRecord | null>(null);
  const currentMember = useCurrentMember();
  const isAdminViewer = isAdminRole(currentMember?.role);
  const viewerType = memberTypeOf(currentMember);
  /** Ledger balance for field members; null for Admin/HO, who have no wallet. */
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [walletChecked, setWalletChecked] = useState(false);
  /** Mentors / trainees / MLAs need ledger balance for report actions; Admin/HO does not. */
  const [memberId, setMemberId] = useState<number | null>(null);
  const [isMentor, setIsMentor] = useState(false);
  const [isTrainee, setIsTrainee] = useState(false);
  const [requestingCab, setRequestingCab] = useState<ReportRecord | null>(null);
  const [topUpMessage, setTopUpMessage] = useState<string | null>(null);
  const [phoneRecord, setPhoneRecord] = useState<ReportRecord | null>(null);

  const loadReports = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const [member, reports] = await Promise.all([getMe(signal), getMyReports(signal)]);
      setMemberId(member.mid);
      setIsMentor(member.role === 'Mentor');
      const trainee = isTraineeLogin(member);
      setIsTrainee(trainee);
      const needsWallet = !trainee && (member.role === 'Mentor' || member.role === 'Trainee' || member.role === 'MLA');
      if (needsWallet) {
        const ledger = await getMyLedger(signal);
        const balance = ledger.available_balance ?? 0;
        setWalletBalance(balance);
        if (!signal?.aborted && balance < 0) {
          setTopUpMessage(negativeBalanceMessage(balance));
        }
      } else {
        setWalletBalance(null);
      }
      setWalletChecked(true);
      setRecords(reportListToRecords(reports));
      setLoadError('');
    } catch {
      if (!signal?.aborted) setLoadError('Unable to load reports.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadReports(controller.signal);
    return () => controller.abort();
  }, [loadReports]);

  const loadedOnceRef = useRef(false);
  const [pendingCabScan, setPendingCabScan] = useState<string | null>(null);

  useEffect(() => {
    if (!openCabForScan) return;
    setPendingCabScan(openCabForScan);
    onCabOpened?.();
    if (loadedOnceRef.current) void loadReports();
  }, [openCabForScan, onCabOpened, loadReports]);

  useEffect(() => {
    if (loading) return;
    loadedOnceRef.current = true;
    if (!pendingCabScan) return;
    const target = records.find((row) => row.scanId.toLowerCase() === pendingCabScan.toLowerCase());
    setPendingCabScan(null);
    if (target) {
      setQuery(target.scanId);
    } else {
      showError(`Report ${pendingCabScan} was not found in My Reports.`);
    }
  }, [loading, records, pendingCabScan, showError]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((row) => {
      if (!matchesReportStatusFilter(row.status, statusFilter)) return false;
      if (!q) return true;
      return (
        row.details.name.toLowerCase().includes(q) ||
        row.scanId.toLowerCase().includes(q) ||
        row.reportName.toLowerCase().includes(q)
      );
    });
  }, [records, query, statusFilter]);

  const listPagination = useClientPagination(filtered, REPORTS_PAGE_SIZE, `${query}-${statusFilter}`);
  const rowOffset = (listPagination.page - 1) * listPagination.pageSize;

  const stats = useMemo(
    () => ({
      total: records.length,
      ready: records.filter((r) => isReportReady(r.status)).length,
      // GBP Plus: every package above ₹2,500 (GBPA Plus, GBPB Plus and ₹5,000 reports, stored on GBPB Plus).
      plus: records.filter((r) => packageForPlan(r.plan).price > 2500).length,
      cab: records.filter((r) => r.cabRequestedAt).length,
    }),
    [records]
  );

  /** Report actions and downloads are on hold only while the ledger is negative; ₹0 is fine. */
  const walletBlocked = walletChecked && walletBalance !== null && walletBalance < 0;
  const canUseActions = !walletBlocked;
  const walletBlockTitle = 'Your ledger balance is negative · top up to continue';
  const reportDues = walletBalance !== null && walletBalance < 0 ? -walletBalance : 0;
  const duesTitle = `Your ledger balance is −₹${reportDues.toLocaleString('en-IN')} · top up to download`;

  const downloadMax = currentMember?.report_download_max;
  const mlaDownloadBlocked = (row: ReportRecord) => !canDownloadPrice(downloadMax, priceOf(row.details.mrp));

  const downloadTitle = (row: ReportRecord, ready: boolean) => {
    if (reportDues > 0) return duesTitle;
    if (!ready) return 'The report can be downloaded once it is Ready to Download';
    if (mlaDownloadBlocked(row)) return downloadBlockedTitle(downloadMax, priceOf(row.details.mrp));
    return 'Download report PDF';
  };

  const upgradeTitle = (topPlan: boolean) => {
    if (topPlan) return 'Already on GBPB Plus';
    if (walletBlocked) return walletBlockTitle;
    return 'Upgrade to a higher GBP package';
  };

  /** Mentors also see their MLAs' scans, but only for CAS; the backend refuses other actions on them. */
  const isMlaRow = (row: ReportRecord) => isMentor && memberId != null && row.ownerId !== memberId;
  /** Mentors only view their MLAs' scans. */
  const isViewOnlyRow = (row: ReportRecord) => isMlaRow(row);
  const viewOnlyTitle = MLA_VIEW_ONLY;
  /** X report on a small package: Download is replaced by Upgrade until upgraded or exempted. */
  const casGate = (row: ReportRecord) => Boolean(row.casUpgradeRequired);
  const casGateTitle = 'X report · upgrade the package or request an exemption to download';

  const uploaderLabel = (row: ReportRecord) => {
    if (isTrainee) return 'Uploaded by you';
    const who = row.ownerId === memberId ? 'you' : row.ownerName || 'Unknown';
    const role = row.ownerId !== memberId && row.cabEligible ? ' (MLA)' : '';
    const forTrainee = row.uploadedForTrainee && row.details.referredBy ? ` for ${row.details.referredBy}` : '';
    return `Uploaded by ${who}${role}${forTrainee}`;
  };

  /** The MLA asks their mentor for CAS inputs with a voice note, once per scan (also after an automatic CAS). */
  const canRequestCab = (row: ReportRecord) =>
    row.ownerId === memberId &&
    !row.uploadedForTrainee &&
    Boolean(row.cabEligible) &&
    !row.cabRequestAudioUrl &&
    !row.cabFeedback;

  // Mentors debit requested CAS from the CAS page; here the column only shows its state.
  const cabDisabled = (row: ReportRecord) => !canRequestCab(row);

  const handleRequestCab = async (record: ReportRecord, audio: Blob, filename: string) => {
    try {
      const res = await requestCabInputs(record.scanId, audio, filename);
      setRecords((prev) => prev.map((row) => (row.id === record.id ? { ...row, cabRequestedAt: res.requested_at } : row)));
      showSuccess(`Voice note sent. Your mentor will share inputs for scan ${record.scanId}.`);
      void loadReports();
      return true;
    } catch (err) {
      showError(apiErrorDetail(err, 'Could not send the request. Please try again.'));
      return false;
    }
  };

  const onCabClick = (row: ReportRecord) => {
    if (canRequestCab(row)) setRequestingCab(row);
  };

  const isOwnNonMlaScan = (row: ReportRecord) => row.ownerId === memberId && !row.cabEligible;

  const cabTitle = (row: ReportRecord) => {
    if (isOwnNonMlaScan(row)) return 'Your own scan · CAS is only for scans your mentees upload';
    if (row.uploadedForTrainee) return 'Uploaded by a consultant · CAS is raised when the X report is upgraded';
    if (canRequestCab(row)) {
      return row.cabRequestedAt
        ? 'CAS was raised on upgrade · record a voice note for your mentor'
        : 'Record a voice note asking your mentor for CAS inputs';
    }
    if (row.ownerId === memberId) return `CAS requested ${row.cabRequestedAt ?? ''} · your mentor shares inputs personally`;
    if (row.cabRequestedAt) return `CAS requested on ${row.cabRequestedAt} · debit it from MIS · CAS`;
    return 'CAS not requested yet';
  };

  const cabLabel = (row: ReportRecord) => {
    if (isOwnNonMlaScan(row)) return 'Own scan';
    if (row.uploadedForTrainee) return row.cabRequestedAt ? 'Requested ✓' : 'Consultant scan';
    if (canRequestCab(row)) return row.cabRequestedAt ? 'Add voice note' : 'Request';
    if (row.ownerId !== memberId) return row.cabRequestedAt ? 'Requested' : 'Not requested';
    return 'Requested ✓';
  };

  const handleDownload = async (record: ReportRecord) => {
    if (walletBlocked || reportDues > 0) {
      setTopUpMessage(negativeBalanceMessage(walletBalance ?? -reportDues));
      return;
    }
    if (mlaDownloadBlocked(record)) {
      showError(downloadBlockedTitle(downloadMax, priceOf(record.details.mrp)));
      return;
    }
    if (record.flaggedX && !record.details.phone.trim()) {
      setPhoneRecord(record);
      return;
    }
    try {
      await authorizeReportDownload(record.numericId);
      await downloadReportPdf(record);
      showSuccess(`Report for scan ${record.scanId} downloaded.`);
    } catch (err) {
      const detail = apiErrorDetail(err, 'Download failed. Please try again.');
      if (err instanceof ApiError && err.status === 403 && /balance/i.test(detail)) {
        setTopUpMessage(detail);
        return;
      }
      showError(detail);
    }
  };

  const handleSavePhone = async (record: ReportRecord, phone: string) => {
    try {
      const updated = await setReportClientPhone(record.numericId, phone);
      setRecords((prev) => applyReportUpdate(prev, updated));
      setPhoneRecord(null);
      await handleDownload({ ...record, details: { ...record.details, phone } });
    } catch (err) {
      showError(apiErrorDetail(err, 'Could not save the mobile number.'));
    }
  };

  const downloadLocked = (row: ReportRecord, ready: boolean) =>
    isViewOnlyRow(row) || !ready || walletBlocked || reportDues > 0 || mlaDownloadBlocked(row);

  const handleUpgrade = async (record: ReportRecord, targetPrice: number) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const updated = await upgradeReport(record.numericId, String(targetPrice));
      setRecords((prev) => applyReportUpdate(prev, updated));
      showSuccess(`Scan ${record.scanId} upgraded to ${formatPrice(targetPrice)}. The upgraded report will be available shortly.`);
    } catch (err) {
      showError(apiErrorDetail(err, 'Upgrade failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleExempt = async (record: ReportRecord) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const updated = await exemptReport(record.numericId);
      setRecords((prev) => applyReportUpdate(prev, updated));
      showSuccess(`Exemption recorded for ${record.scanId}. ${record.casExemptionAmount ?? ''} debited from My Wallet.`.trim());
    } catch (err) {
      showError(apiErrorDetail(err, 'Could not record the exemption. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (record: ReportRecord) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await deleteReport(record.numericId);
      setRecords((prev) => prev.filter((row) => row.id !== record.id));
      showSuccess(`Scan ${record.scanId} and its report were deleted.`);
    } catch {
      showError('Delete failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderCard = (row: ReportRecord, index: number) => {
    const chip = reportStatusStyles(row.status);
    const ready = isReportReady(row.status);
    const topPlan = upgradePricesAbove(row.details.mrp).length === 0;
    const plan = packageForPlan(row.plan);
    const avatar = avatarPalette[index % avatarPalette.length];

    return (
      <article
        key={row.id}
        className={row.flaggedX ? 'reports-card row-flagged' : 'reports-card'}
        {...flagTip.bind(row.flaggedX ? FLAG_X_TIP : null)}
      >
        <header className="reports-card-top">
          <span className="reports-card-avatar" style={avatar} aria-hidden="true">
            {initials(row.details.name)}
          </span>
          <div className="reports-card-idblock">
            <span className="reports-card-name">{row.details.name || 'Unnamed client'}</span>
            <span className="reports-card-meta">
              {row.scanId}
              {row.details.gender ? ` · ${row.details.gender}` : ''}
              {row.details.age ? ` · ${row.details.age} yrs` : ''}
            </span>
            <span className="reports-card-meta reports-uploader">{uploaderLabel(row)}</span>
          </div>
          <span className="scans-status-chip" style={chip}>
            {displayReportStatus(row.status)}
          </span>
        </header>

        <div className="reports-card-file">
          <span className="reports-card-file-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
            </svg>
          </span>
          <div className="reports-card-file-body">
            <span className="reports-card-file-name" title={row.reportName}>
              {row.reportName}
            </span>
            <span className="reports-card-file-meta">
              {reportMetaLine(row, ready)}
            </span>
          </div>
          <span
            className={`reports-plan-badge${
              plan.id === 'GBPB Plus' ? ' is-premium' : plan.id === 'GBPBasic' ? ' is-basic' : ''
            }`}
          >
            {row.details.mrp || plan.id}
          </span>
        </div>

        <footer className="reports-card-actions">
          {casGate(row) ? (
            <button type="button" className="reports-card-download" title={casGateTitle} onClick={() => setUpgradingRecord(row)}>
              Upgrade
            </button>
          ) : (
          <button
            type="button"
            className="reports-card-download"
            disabled={downloadLocked(row, ready)}
            title={isViewOnlyRow(row) ? viewOnlyTitle : downloadTitle(row, ready)}
            onClick={() => void handleDownload(row)}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <path d="m7 10 5 5 5-5" />
              <path d="M12 15V3" />
            </svg>
            Download
          </button>
          )}

          <div className="reports-card-tools">
            <button
              type="button"
              className="reports-tool-btn reports-tool-ai"
              disabled
              title="AI-generated reports are coming soon"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
                <circle cx="12" cy="12" r="4" />
              </svg>
              <span className="reports-tool-label">AI Report</span>
              <span className="reports-soon-badge">Soon</span>
            </button>
            <button
              type="button"
              className="reports-tool-btn reports-tool-upgrade"
              disabled={casGate(row) ? false : isViewOnlyRow(row) || topPlan || !canUseActions}
              title={casGate(row) ? casGateTitle : isViewOnlyRow(row) ? viewOnlyTitle : upgradeTitle(topPlan)}
              onClick={() => setUpgradingRecord(row)}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <path d="m16 12-4-4-4 4" />
                <path d="M12 16V8" />
              </svg>
              <span className="reports-tool-label">Upgrade</span>
            </button>
            <button
              type="button"
              className="reports-tool-btn reports-tool-cab"
              disabled={cabDisabled(row)}
              title={cabTitle(row)}
              onClick={() => onCabClick(row)}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 14v-3a9 9 0 0 1 18 0v3" />
                <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
              </svg>
              <span className="reports-tool-label">{cabLabel(row)}</span>
            </button>
            <button
              type="button"
              className="reports-tool-btn reports-tool-delete"
              title={isViewOnlyRow(row) ? viewOnlyTitle : 'Delete scan'}
              disabled={isViewOnlyRow(row)}
              onClick={() => setDeletingRecord(row)}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                <path d="M10 11v6" />
                <path d="M14 11v6" />
              </svg>
            </button>
          </div>
        </footer>
      </article>
    );
  };

  const renderTable = () => (
    <div className="scans-table-wrap">
      <table className="scans-table reports-table">
        <thead>
          <tr>
            <th>Sno</th>
            <th>Scan Id</th>
            <th>Name</th>
            <th>Gender</th>
            <th>Report</th>
            <th className="col-center">Status</th>
            <th className="col-center">Download</th>
            <th className="col-center">AI Report</th>
            <th className="col-center">Upgrade</th>
            <th className="col-center">
              CAS
              <InfoTip label="About CAS">
                <p>
                  <strong>CAS.</strong> X reports on GBP Adult or GBP Basic must be upgraded or exempted before
                  download. Upgrading raises CAS to your mentor automatically; you can also record a voice note here.
                </p>
                <p>
                  Your mentor shares inputs personally, then debits head office from MIS · CAS. Exemption debits 5% of
                  the MRP from My Wallet as a non-compliance debit.
                </p>
              </InfoTip>
            </th>
            <th className="col-center">Delete Scan</th>
          </tr>
        </thead>
        <tbody>
          {listPagination.pageItems.map((row, index) => {
            const chip = reportStatusStyles(row.status);
            const ready = isReportReady(row.status);
            const topPlan = upgradePricesAbove(row.details.mrp).length === 0;
            return (
              <tr
                key={row.id}
                className={row.flaggedX ? 'row-flagged' : undefined}
                {...flagTip.bind(row.flaggedX ? FLAG_X_TIP : null)}
              >
                <td data-label="Sno">{rowOffset + index + 1}</td>
                <td data-label="Scan Id">
                  <span className="scans-table-file-static">{row.scanId}</span>
                  <span className="scans-table-meta reports-uploader">{uploaderLabel(row)}</span>
                </td>
                <td data-label="Name">
                  {row.details.name || '-'}
                  {row.flaggedX && row.details.phone ? (
                    <a
                      className="scans-table-meta"
                      href={whatsappUrl(row.details.phone)}
                      target="_blank"
                      rel="noreferrer"
                      title="Opens WhatsApp if this number has an account"
                    >
                      {row.details.phone} · WhatsApp
                    </a>
                  ) : null}
                </td>
                <td data-label="Gender">{row.details.gender || '-'}</td>
                <td data-label="Report">
                  <span className="scans-table-file-static">{row.reportName}</span>
                  <span className="scans-table-meta">
                    {reportMetaLine(row, ready)}
                  </span>
                </td>
                <td data-label="Status">
                  <span className="scans-status-chip" style={chip}>
                    {displayReportStatus(row.status)}
                  </span>
                </td>
                <td data-label="Download">
                  {casGate(row) ? (
                    <button
                      type="button"
                      className="scans-action-btn reports-action-upgrade"
                      title={casGateTitle}
                      onClick={() => setUpgradingRecord(row)}
                    >
                      Upgrade
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="scans-action-btn scans-action-export"
                      disabled={downloadLocked(row, ready)}
                      title={isViewOnlyRow(row) ? viewOnlyTitle : downloadTitle(row, ready)}
                      onClick={() => void handleDownload(row)}
                    >
                      Download
                    </button>
                  )}
                </td>
                <td data-label="AI Report">
                  <button
                    type="button"
                    className="scans-action-btn reports-action-ai"
                    disabled
                    title="AI-generated reports are coming soon"
                  >
                    AI Report · Soon
                  </button>
                </td>
                <td data-label="Upgrade">
                  <button
                    type="button"
                    className="scans-action-btn reports-action-upgrade"
                    disabled={casGate(row) ? false : isViewOnlyRow(row) || topPlan || !canUseActions}
                    title={casGate(row) ? casGateTitle : isViewOnlyRow(row) ? viewOnlyTitle : upgradeTitle(topPlan)}
                    onClick={() => setUpgradingRecord(row)}
                  >
                    {topPlan ? 'GBPB Plus' : 'Upgrade'}
                  </button>
                </td>
                <td data-label="CAS">
                  <button
                    type="button"
                    className="scans-action-btn reports-action-cab"
                    disabled={cabDisabled(row)}
                    title={cabTitle(row)}
                    onClick={() => onCabClick(row)}
                  >
                    {cabLabel(row)}
                  </button>
                </td>
                <td data-label="Delete Scan">
                  <TrashButton
                    label={isViewOnlyRow(row) ? viewOnlyTitle : 'Delete scan'}
                    disabled={isViewOnlyRow(row)}
                    onClick={() => setDeletingRecord(row)}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <TablePager
        page={listPagination.page}
        pageSize={listPagination.pageSize}
        total={listPagination.total}
        onPageChange={listPagination.setPage}
        className="mis-table-footer"
      />
    </div>
  );

  return (
    <section className="page-section">
      <div className="page-header">
        <div className="page-title-block" style={{ minWidth: 0, flex: 1 }}>
          <h1
            className="page-title"
            style={{
              margin: 0,
              fontSize: typography.roles.pageTitle.fontSize,
              lineHeight: typography.roles.pageTitle.lineHeight,
              fontWeight: typography.roles.pageTitle.fontWeight,
              letterSpacing: typography.roles.pageTitle.letterSpacing,
              color: theme['text-primary'],
            }}
          >
            {isAdminViewer ? 'Reports' : 'My Reports'}
          </h1>
        </div>

        <div className="page-header-actions">
          <button type="button" className="btn-icon mobile-menu-btn" aria-label="Open menu" onClick={onOpenMobileMenu}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <NotificationButton />
          <ProfileAvatarButton onClick={onOpenProfile} />
        </div>
      </div>

      {loading ? (
        <SkeletonReportsStats />
      ) : (
      <div className="reports-stats">
        <div className="reports-stat">
          <span className="reports-stat-icon reports-stat-icon-blue" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
              <path d="M7 12h10" />
            </svg>
          </span>
          <div>
            <span className="reports-stat-value">{stats.total}</span>
            <span className="reports-stat-label">Total scans</span>
          </div>
        </div>
        <div className="reports-stat">
          <span className="reports-stat-icon reports-stat-icon-green" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <path d="m9 11 3 3L22 4" />
            </svg>
          </span>
          <div>
            <span className="reports-stat-value">{stats.ready}</span>
            <span className="reports-stat-label">Reports ready</span>
          </div>
        </div>
        <div className="reports-stat">
          <span className="reports-stat-icon reports-stat-icon-amber" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z" />
            </svg>
          </span>
          <div>
            <span className="reports-stat-value">{stats.plus}</span>
            <span className="reports-stat-label">GBP Plus</span>
          </div>
        </div>
        <div className="reports-stat">
          <span className="reports-stat-icon reports-stat-icon-purple" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 14v-3a9 9 0 0 1 18 0v3" />
              <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
            </svg>
          </span>
          <div>
            <span className="reports-stat-value">{stats.cab}</span>
            <span className="reports-stat-label">CAS requested</span>
          </div>
        </div>
      </div>
      )}

      <div className="dash-card reports-list-card" style={{ width: '100%' }}>
        <div className="reports-toolbar">
          <div>
            <h2 className="scans-card-title">My scans</h2>
          </div>

          <div className="reports-toolbar-controls">
            <div className="reports-search">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
              </svg>
              <input
                type="search"
                placeholder="Search name or scan id"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="reports-filter-group" role="group" aria-label="Filter by status">
              {statusFilters.map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`reports-filter-chip${statusFilter === status ? ' is-active' : ''}`}
                  onClick={() => setStatusFilter(status)}
                >
                  {status}
                </button>
              ))}
            </div>

            <div className="reports-layout-toggle" role="group" aria-label="Switch layout">
              <button
                type="button"
                className={layout === 'cards' ? 'is-active' : ''}
                aria-label="Card view"
                title="Card view"
                onClick={() => setLayout('cards')}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                  <rect x="3" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="3" width="7" height="7" rx="1.5" />
                  <rect x="3" y="14" width="7" height="7" rx="1.5" />
                  <rect x="14" y="14" width="7" height="7" rx="1.5" />
                </svg>
              </button>
              <button
                type="button"
                className={layout === 'table' ? 'is-active' : ''}
                aria-label="Table view"
                title="Table view"
                onClick={() => setLayout('table')}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        {loadError && (
          <p role="alert" style={{ margin: `0 0 ${spacing[4]}`, color: theme.error, fontSize: 14 }}>
            {loadError}
          </p>
        )}

        {loading ? (
          <SkeletonTableCard rows={8} columns={7} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={records.length === 0 ? 'No reports yet' : 'No reports match your search'}
            description={
              records.length === 0
                ? 'Exported scans appear here as soon as they enter preprocessing, and stay visible through reporting.'
                : 'Try a different name, scan id, or status filter.'
            }
            compact
          />
        ) : layout === 'cards' ? (
          <>
            <div className="reports-card-grid">{listPagination.pageItems.map(renderCard)}</div>
            <TablePager
              page={listPagination.page}
              pageSize={listPagination.pageSize}
              total={listPagination.total}
              onPageChange={listPagination.setPage}
              className="mis-table-footer"
            />
          </>
        ) : (
          renderTable()
        )}
      </div>

      <UpgradeReportModal
        open={Boolean(upgradingRecord)}
        record={upgradingRecord}
        onClose={() => setUpgradingRecord(null)}
        onConfirm={handleUpgrade}
        onExempt={(record) => void handleExempt(record)}
        memberType={viewerType}
      />
      <TopUpRequiredModal message={topUpMessage} onClose={() => setTopUpMessage(null)} onTopUp={onOpenLedger} />
      <CabRequestModal
        key={requestingCab?.id ?? 'none'}
        record={requestingCab} onClose={() => setRequestingCab(null)} onSend={handleRequestCab} />
      <DeleteScanModal
        open={Boolean(deletingRecord)}
        record={deletingRecord}
        onClose={() => setDeletingRecord(null)}
        onConfirm={handleDelete}
      />
      <ClientPhoneModal record={phoneRecord} onClose={() => setPhoneRecord(null)} onSave={handleSavePhone} />
      {flagTip.tooltip}
    </section>
  );
}
