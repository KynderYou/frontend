import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LuTrash2 } from 'react-icons/lu';
import {
  claimHoScan,
  downloadHoScanExcel,
  getHoScanDetail,
  getHoScanExcelData,
  getHoScans,
  getRecycleBin,
  hoScanAction,
  isApiError,
  resolveHoScanImages,
  saveHoScanDraft,
  uploadHoScanReport,
  VIEW_DATA_UNTIL,
} from '../../api';
import { colors, spacing, typography } from '../../styles/theme';
import { useCursorTooltip } from '../../hooks/useCursorTooltip';
import { EmptyState } from '../common/EmptyState';
import { SkeletonTableCard } from '../common/Skeleton';
import { TablePager } from '../common/TablePager';
import { useToast } from '../common/ToastProvider';
import { useClientPagination } from '../../hooks/useClientPagination';
import { NotificationButton } from '../Layout/NotificationButton';
import { ProfileAvatarButton } from '../Layout/ProfileAvatarButton';
import { HoEditScanModal } from './HoEditScanModal';
import { HoRecycleBinModal } from './HoRecycleBinModal';
import { ScansMlaPage } from './ScansMlaPage';
import { hoScanListToRecords, type HoScanRecord, type HoSectionId } from './hoScanApiMapper';
import { ProcessScanModal, type ProcessScanMode, type ProcessScanPayload, type ScanFingerPayload } from './ProcessScanModal';
import { scanStatusStyles } from './scanStatusStyles';
import type { HoScanActionPayload, ProcessDraftFinger } from '../../api/types';
import { useCurrentMember } from '../Auth/MemberContext';
import type { ScanImage } from './scanTypes';

const theme = colors.light;
const HO_SCANS_PAGE_SIZE = 12;

function revokeResolvedImages(images: ScanImage[] | null) {
  if (!images) return;
  for (const image of images) {
    if (image.url.startsWith('blob:')) {
      URL.revokeObjectURL(image.url);
    }
  }
}

type ScansHoPageProps = {
  isAdmin?: boolean;
  /** Shows the Upload Scan tab (first tab, open by default). */
  canUpload?: boolean;
  /** Shows the head office queues (Preprocess for mentors only; every other queue for admins). */
  canProcess?: boolean;
  onOpenMobileMenu?: () => void;
  onOpenProfile?: () => void;
  onOpenLedger?: () => void;
  /** Scan code from a notification: open that scan's panel once the queues load. */
  openScanCode?: string | null;
  onScanOpened?: () => void;
};

const sectionLabels: Record<HoSectionId, string> = {
  preprocess: 'Preprocess',
  process: 'Process',
  review: 'Review',
  download: 'Download',
  report: 'Upload',
};

const sectionMeta: Record<HoSectionId, { title: string }> = {
  preprocess: {
    title: 'Preprocess',
  },
  process: {
    title: 'Process',
  },
  review: {
    title: 'Flag Review',
  },
  download: {
    title: 'Download',
  },
  report: {
    title: 'Report Upload',
  },
};

function actionPayloadFromProcess(record: ProcessScanPayload) {
  return {
    fingers: record.fingers.map((item) => ({
      finger: item.finger,
      main_pattern: item.mainPattern,
      sub_pattern: item.subPattern,
      urc: item.urc,
      rrc: item.rrc,
      lfo: item.lfo,
    })),
  };
}

function mapApiFingers(
  fingers: { finger: string; main_pattern: string; sub_pattern: string; urc: number; rrc: number; lfo: number }[] | undefined,
) {
  return (fingers ?? []).map((item) => ({
    finger: item.finger,
    mainPattern: item.main_pattern,
    subPattern: item.sub_pattern,
    urc: item.urc,
    rrc: item.rrc,
    lfo: item.lfo,
  }));
}

function toProcessRecord(
  row: HoScanRecord,
  initialFingers?: ReturnType<typeof mapApiFingers>,
  draft?: ProcessDraftFinger[] | null,
) {
  return {
    scanId: row.scanId,
    name: row.name,
    gender: row.gender,
    age: row.age,
    phone: row.phone,
    defaultPattern: row.mainPattern,
    defaultSubPattern: row.subPattern,
    defaultFinger: row.finger,
    urc: row.urc,
    rrc: row.rrc,
    lfo: row.lfo,
    flaggedX: row.flaggedX,
    initialFingers,
    draft,
  };
}

/** Admin-uploaded scans carry a 0% billing preview from the API and are not billed. */
function isHeadOfficeScan(record: HoScanRecord): boolean {
  return record.billingPercent === 0;
}

function HoDebitScanModal({
  open,
  record,
  onClose,
  onConfirm,
}: {
  open: boolean;
  record: HoScanRecord | null;
  onClose: () => void;
  onConfirm: (record: HoScanRecord) => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || !record) return null;

  const billingLabel = record.billingPercent ? `${record.billingPercent}%` : 'billing %';
  const debitAmount = record.reportDebitAmount ?? '-';
  const headOffice = isHeadOfficeScan(record);

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel reports-delete-modal" role="dialog" aria-modal="true" aria-labelledby="ho-debit-scan-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="ho-debit-scan-title" className="modal-title">
              {headOffice ? 'Finish report?' : 'Debit report billing?'}
            </h2>
            <p className="modal-subtitle">
              Scan {record.scanId} · {record.name}
            </p>
          </div>
          <button type="button" className="btn-icon" aria-label="Close" onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="modal-body">
          {headOffice ? (
            <p className="reports-delete-warning">
              This is a head office scan uploaded by <strong>{record.scanBy}</strong>, so there is no report
              billing. The report moves to My Reports.
            </p>
          ) : (
            <p className="reports-delete-warning">
              This will debit <strong>{debitAmount}</strong> from the company ledger and credit it to{' '}
              <strong>{record.scanBy}</strong> using <strong>{billingLabel}</strong> of the report MRP{' '}
              <strong>{record.cost}</strong>.
            </p>
          )}
          {!headOffice && record.pendingTopup ? (
            <p className="reports-delete-warning" role="alert" style={{ color: theme.error }}>
              <strong>{record.scanBy}</strong> has a top-up of <strong>{record.pendingTopup}</strong> that is not
              verified yet. Verify it in Top-ups before debiting, or the report download stays on hold.
            </p>
          ) : null}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-pill-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-pill-primary"
            disabled={!record.reportDebitAmount}
            onClick={() => {
              onConfirm(record);
              onClose();
            }}
          >
            {headOffice ? 'Finish' : 'Confirm debit'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ScansHoPage({
  isAdmin = true,
  canUpload = false,
  canProcess = true,
  onOpenMobileMenu,
  onOpenProfile,
  onOpenLedger,
  openScanCode,
  onScanOpened,
}: ScansHoPageProps) {
  const { showSuccess, showError } = useToast();
  const [uploadTab, setUploadTab] = useState((canUpload || !canProcess) && !(openScanCode && canProcess));
  const [activeSection, setActiveSection] = useState<HoSectionId>(isAdmin ? 'process' : 'preprocess');
  const [records, setRecords] = useState<HoScanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [acting, setActing] = useState(false);
  const reportInputRef = useRef<HTMLInputElement>(null);
  const reportTargetRef = useRef<HoScanRecord | null>(null);
  const [debitTarget, setDebitTarget] = useState<HoScanRecord | null>(null);
  const [viewData, setViewData] = useState<{ scanId: string; headers: string[]; rows: (string | number)[][] } | null>(
    null,
  );
  const [binOpen, setBinOpen] = useState(false);
  const [editRow, setEditRow] = useState<HoScanRecord | null>(null);
  const [binCount, setBinCount] = useState(0);
  const closeBin = useCallback(() => setBinOpen(false), []);
  const flagTip = useCursorTooltip();
  const [panelTarget, setPanelTarget] = useState<HoScanRecord | null>(null);
  const [panelImages, setPanelImages] = useState<ScanImage[] | null>(null);
  const [panelFingers, setPanelFingers] = useState<ScanFingerPayload[] | null>(null);
  const [panelImagesLoading, setPanelImagesLoading] = useState(false);
  const [panelMode, setPanelMode] = useState<ProcessScanMode>('process');
  const [panelDraft, setPanelDraft] = useState<ProcessDraftFinger[] | null>(null);
  const myId = useCurrentMember()?.mid;
  /** Another admin opened this Process scan: it is theirs to finish. */
  const heldByOther = (row: HoScanRecord) =>
    row.section === 'process' && row.processedById != null && row.processedById !== myId;

  useEffect(() => {
    if (!isAdmin && activeSection !== 'preprocess') {
      setActiveSection('preprocess');
    }
    if (isAdmin && activeSection === 'preprocess') {
      setActiveSection('process');
    }
  }, [isAdmin, activeSection]);

  const loadScans = useCallback(async (signal?: AbortSignal) => {
    if (!canProcess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const scans = await getHoScans(signal);
      setRecords(hoScanListToRecords(scans));
      setLoadError('');
    } catch {
      if (!signal?.aborted) setLoadError('Unable to load scans for processing.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [canProcess]);

  useEffect(() => {
    if (uploadTab) return;
    const controller = new AbortController();
    loadScans(controller.signal);
    return () => controller.abort();
  }, [loadScans, uploadTab]);

  const refreshBinCount = useCallback(
    async (signal?: AbortSignal) => {
      if (!isAdmin) return;
      try {
        const bin = await getRecycleBin(signal);
        setBinCount(bin.length);
      } catch {
        // The badge is informational; the bin itself reports load errors when opened.
      }
    },
    [isAdmin],
  );

  useEffect(() => {
    const controller = new AbortController();
    void refreshBinCount(controller.signal);
    return () => controller.abort();
  }, [refreshBinCount]);

  const openFingerprintPanel = (row: HoScanRecord, mode: ProcessScanMode) => {
    setPanelMode(mode);
    setPanelTarget(row);
  };

  useEffect(() => {
    if (!openScanCode || !canProcess) return;
    if (uploadTab) {
      setUploadTab(false);
      return;
    }
    if (loading) return;
    const row = records.find((r) => r.scanId === openScanCode);
    if (row) {
      // Admins work preprocess-stage scans from the Process tab.
      const section: HoSectionId = isAdmin && row.section === 'preprocess' ? 'process' : row.section;
      setActiveSection(section);
      openFingerprintPanel(row, section as ProcessScanMode);
    }
    onScanOpened?.();
  }, [openScanCode, canProcess, uploadTab, loading, records, isAdmin, onScanOpened]);

  useEffect(() => {
    if (!panelTarget) {
      setPanelImages((prev) => {
        revokeResolvedImages(prev);
        return null;
      });
      setPanelFingers(null);
      setPanelDraft(null);
      setPanelImagesLoading(false);
      return;
    }

    const controller = new AbortController();
    setPanelImagesLoading(true);

    void (async () => {
      try {
        // Opening a Process scan claims it for this admin; another admin's scan is refused (409).
        const detail =
          panelMode === 'process'
            ? await claimHoScan(panelTarget.numericId, controller.signal)
            : await getHoScanDetail(panelTarget.numericId, controller.signal);
        const resolved = await resolveHoScanImages(detail);
        if (controller.signal.aborted) {
          revokeResolvedImages(resolved.scan_images);
          return;
        }
        setPanelImages((prev) => {
          revokeResolvedImages(prev);
          return resolved.scan_images;
        });
        setPanelFingers(mapApiFingers(detail.fingers));
        setPanelDraft(detail.process_draft ?? null);
      } catch (err) {
        if (controller.signal.aborted) return;
        if (isApiError(err) && err.status === 409) {
          const detail = (err.body as { detail?: unknown } | null)?.detail;
          showError(typeof detail === 'string' ? detail : 'Another admin is processing this scan.');
          setPanelTarget(null);
          void loadScans();
          return;
        }
        setPanelImages((prev) => {
          revokeResolvedImages(prev);
          return [];
        });
        setPanelFingers([]);
      } finally {
        if (!controller.signal.aborted) {
          setPanelImagesLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [panelTarget, panelMode, showError, loadScans]);

  const panelScanId = panelTarget?.numericId;
  const lastSaveRef = useRef<Promise<void>>(Promise.resolve());
  const saveDraft = useCallback(
    (fingers: ProcessDraftFinger[]) => {
      if (panelScanId == null) return;
      // Best effort: a failed autosave is retried with the next change.
      lastSaveRef.current = saveHoScanDraft(panelScanId, fingers).catch(() => {});
    },
    [panelScanId],
  );

  // After the panel closes (its last draft flushed first), reload so the Process % is current.
  const hadPanelRef = useRef(false);
  useEffect(() => {
    if (panelTarget) {
      hadPanelRef.current = true;
      return;
    }
    if (!hadPanelRef.current) return;
    hadPanelRef.current = false;
    void lastSaveRef.current.then(() => loadScans());
  }, [panelTarget, loadScans]);

  // The row as last loaded, so a retry after a conflict refresh sends the current section.
  const editTarget = editRow ? (records.find((item) => item.numericId === editRow.numericId) ?? editRow) : null;
  const visibleSections = useMemo(() => {
    if (!canProcess) return [] as HoSectionId[];
    // Admins have no separate Preprocess tab: those scans are handled in Process.
    return isAdmin
      ? (Object.keys(sectionLabels) as HoSectionId[]).filter((id) => id !== 'preprocess')
      : (['preprocess'] as HoSectionId[]);
  }, [isAdmin, canProcess]);

  const canOpenSection =
    (!isAdmin && activeSection === 'preprocess') ||
    (isAdmin && (activeSection === 'process' || activeSection === 'review'));

  const grouped = useMemo(
    () => ({
      preprocess: records.filter((record) => record.section === 'preprocess'),
      // Admins enter patterns and URC/RRC on one screen, so scans waiting for preprocess sit in their Process tab.
      process: records.filter(
        (record) => record.section === 'process' || (isAdmin && record.section === 'preprocess'),
      ),
      review: records.filter((record) => record.section === 'review'),
      download: records.filter((record) => record.section === 'download'),
      report: records.filter((record) => record.section === 'report'),
    }),
    [records, isAdmin]
  );

  const runAction = async (
    row: HoScanRecord,
    action: string,
    fields?: Omit<HoScanActionPayload, 'action' | 'expected_section'>,
    message?: string,
  ): Promise<boolean> => {
    if (acting) return false;
    setActing(true);
    try {
      const result = await hoScanAction(row.numericId, { action, expected_section: row.section, ...fields });
      const label = row.name ? `${row.scanId} (${row.name})` : row.scanId;
      if (result === null) {
        setRecords((prev) => prev.filter((item) => item.numericId !== row.numericId));
        showSuccess(message ?? `Scan ${label} deleted from report upload.`);
      } else if (action === 'debit') {
        setRecords((prev) => prev.filter((item) => item.numericId !== row.numericId));
        showSuccess(`${label} moved to Reports.${message ? ` ${message}` : ''}`);
      } else if (!(result.section in sectionLabels)) {
        setRecords((prev) => prev.filter((item) => item.numericId !== row.numericId));
        showSuccess(`${label} rejected · sent back to ${row.scanBy} to fix and resubmit.`);
      } else {
        const mapped = hoScanListToRecords([result]);
        setRecords((prev) => prev.map((item) => (item.numericId === row.numericId ? mapped[0] : item)));
        if (mapped[0].section !== row.section) {
          showSuccess(`${label} moved to ${sectionLabels[mapped[0].section]}.`);
        } else {
          showSuccess(message ?? `Scan ${label} updated.`);
        }
      }
      return true;
    } catch (err) {
      const detail = isApiError(err) ? (err.body as { detail?: unknown } | null)?.detail : null;
      showError(typeof detail === 'string' && detail ? detail : 'Action failed. Please try again.');
      if (isApiError(err) && err.status === 409) void loadScans();
      return false;
    } finally {
      setActing(false);
    }
  };

  const pickReportFile = (row: HoScanRecord) => {
    reportTargetRef.current = row;
    reportInputRef.current?.click();
  };

  const handleReportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const row = reportTargetRef.current;
    reportTargetRef.current = null;
    if (!file || !row || acting) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      showError('Report must be a PDF file.');
      return;
    }
    setActing(true);
    try {
      const updated = await uploadHoScanReport(row.numericId, file);
      // Show the picked file's own name until reload, so H.O can confirm the right PDF went up.
      const mapped = hoScanListToRecords([{ ...updated, report_file_name: file.name }]);
      setRecords((prev) => prev.map((item) => (item.numericId === row.numericId ? mapped[0] : item)));
      showSuccess(`${file.name} uploaded for ${row.scanId}.`);
    } catch (err) {
      const detail = isApiError(err) ? (err.body as { detail?: unknown } | null)?.detail : null;
      showError(typeof detail === 'string' ? detail : `Could not upload the report for ${row.scanId}.`);
    } finally {
      setActing(false);
    }
  };

  const handleExcelDownload = async (row: HoScanRecord) => {
    if (acting) return;
    try {
      await downloadHoScanExcel(row.numericId, row.scanId);
    } catch {
      showError(`Could not download the Excel sheet for ${row.scanId}.`);
      return;
    }
    if (row.section === 'download') {
      await runAction(row, 'download');
    } else {
      showSuccess(`Excel sheet for ${row.scanId} downloaded.`);
    }
  };

  const handleViewData = async (row: HoScanRecord) => {
    try {
      const data = await getHoScanExcelData(row.numericId);
      setViewData({ scanId: row.scanId, ...data });
    } catch {
      showError(`Could not load the sheet data for ${row.scanId}.`);
    }
  };
  const showViewData = new Date() <= VIEW_DATA_UNTIL;

  const rows = grouped[activeSection];
  const listPagination = useClientPagination(rows, HO_SCANS_PAGE_SIZE, activeSection);
  const rowOffset = (listPagination.page - 1) * listPagination.pageSize;
  const meta = sectionMeta[activeSection];
  const showImages = activeSection !== 'process';
  const showProcessedBy = activeSection !== 'preprocess' && activeSection !== 'report';

  const showFlagColumn = isAdmin && activeSection === 'review';

  const panelProcessRecord = useMemo(
    () => (panelTarget ? toProcessRecord(panelTarget, panelFingers ?? undefined, panelDraft) : null),
    [panelTarget, panelFingers, panelDraft],
  );

  return (
    <section className="page-section ho-scans-page">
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
            Scans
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

      <div className="dash-card ho-scans-nav-card">
        <div className="ho-scans-nav" role="tablist" aria-label="Scan sections">
          {canUpload ? (
            <button
              type="button"
              role="tab"
              aria-selected={uploadTab}
              className={`ho-scans-nav-btn${uploadTab ? ' is-active' : ''}`}
              onClick={() => setUploadTab(true)}
            >
              Upload Scan
            </button>
          ) : null}
          {visibleSections.map((section) => {
            const active = !uploadTab && activeSection === section;
            return (
              <button
                key={section}
                type="button"
                role="tab"
                aria-selected={active}
                className={`ho-scans-nav-btn${active ? ' is-active' : ''}`}
                onClick={() => {
                  setUploadTab(false);
                  setActiveSection(section);
                }}
              >
                {sectionLabels[section]}
              </button>
            );
          })}
        </div>
      </div>

      {uploadTab ? (
        <ScansMlaPage embedded onOpenLedger={onOpenLedger} />
      ) : (
      <>
      {loadError && (
        <p role="alert" style={{ margin: `0 0 ${spacing[4]}`, color: theme.error, fontSize: 14 }}>
          {loadError}
        </p>
      )}

      <div className="dash-card scans-table-card ho-scans-card">
        <div className="scans-card-head">
          <div>
            <h2 className="scans-card-title">{meta.title}</h2>
          </div>
          <span className="scans-card-meta">{rows.length}</span>
        </div>

        {loading ? (
          <SkeletonTableCard rows={10} columns={8} />
        ) : rows.length === 0 ? (
          <EmptyState
            title={`No scans in ${sectionLabels[activeSection]}`}
            description="Exported MLA scans will appear here when they reach this Head Office stage."
            compact
          />
        ) : (
          <div className="scans-table-wrap">
            <table className="scans-table ho-scans-table">
              <thead>
                <tr>
                  <th>Sno</th>
                  <th>Scan Id</th>
                  <th>Name</th>
                  <th>Scan By</th>
                  <th className="col-center">CW</th>
                  <th>Cost</th>
                  {showImages ? <th className="col-center">Images</th> : null}
                  {showProcessedBy ? <th>Processed By</th> : null}
                  {showFlagColumn ? <th className="col-center">Flag</th> : null}
                  {activeSection === 'process' ? <th className="col-center">Client Data</th> : null}
                  <th className="col-center">Status</th>
                  {activeSection === 'preprocess' ? <th className="col-center">Skip</th> : null}
                  {activeSection === 'download' ? (
                    <th className="col-center">Download</th>
                  ) : null}
                  {activeSection === 'report' ? (
                    <>
                      <th className="col-center">Upload</th>
                      <th className="col-center">Debit</th>
                    </>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {listPagination.pageItems.map((row, index) => {
                  const chip = scanStatusStyles(row.status);
                  const canOpenFingerprint = canOpenSection && !heldByOther(row);
                  return (
                    <tr
                      key={row.id}
                      className={
                        [
                          canOpenFingerprint ? 'ho-scans-row-clickable' : '',
                          row.upgradedToPlan ? 'row-upgraded' : row.flaggedX ? 'row-flagged' : '',
                        ]
                          .filter(Boolean)
                          .join(' ') || undefined
                      }
                      {...flagTip.bind(
                        [
                          row.upgradedToPlan ? `Upgraded to ${row.upgradedToPlan} · regenerate the report` : '',
                          row.flaggedX ? 'Flag X · complex scan' : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || null,
                      )}
                      onClick={
                        canOpenFingerprint
                          ? () => openFingerprintPanel(row, activeSection as ProcessScanMode)
                          : undefined
                      }
                      onKeyDown={
                        canOpenFingerprint
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openFingerprintPanel(row, activeSection as ProcessScanMode);
                              }
                            }
                          : undefined
                      }
                      tabIndex={canOpenFingerprint ? 0 : undefined}
                      role={canOpenFingerprint ? 'button' : undefined}
                      aria-label={canOpenFingerprint ? `Open fingerprint panel for ${row.scanId}` : undefined}
                    >
                      <td data-label="Sno">{rowOffset + index + 1}</td>
                      <td data-label="Scan Id">
                        {canOpenFingerprint ? (
                          <button
                            type="button"
                            className="ho-scans-scan-id-link"
                            onClick={(e) => {
                              e.stopPropagation();
                              openFingerprintPanel(row, activeSection as ProcessScanMode);
                            }}
                          >
                            {row.scanId}
                          </button>
                        ) : (
                          row.scanId
                        )}
                      </td>
                      <td data-label="Name">
                        {row.name}
                        {row.upgradedToPlan ? (
                          <span className="ho-scans-upgraded-chip">Upgraded to {row.upgradedToPlan}</span>
                        ) : null}
                      </td>
                      <td data-label="Scan By">{row.scanBy}</td>
                      <td data-label="CW">{row.cw ? 'Yes' : 'No'}</td>
                      <td data-label="Cost">{row.cost}</td>
                      {showImages ? (
                        <td data-label="Images">
                          <span className="ho-scans-image-count">{row.images}</span>
                        </td>
                      ) : null}
                      {showProcessedBy ? <td data-label="Processed By">{row.processedBy}</td> : null}
                      {showFlagColumn ? (
                        <td data-label="Flag" className="col-center">
                          {row.flaggedX ? (
                            <span className="process-scan-flag-chip" title="Complex scan, CAS required">
                              Flag X
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                      ) : null}
                      {activeSection === 'process' ? (
                        <td data-label="Client Data" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="scans-action-btn"
                            disabled={acting || !canOpenFingerprint}
                            title={
                              canOpenFingerprint
                                ? 'Fix the upload details, or reject the scan back to the uploader'
                                : 'Another admin is processing this scan'
                            }
                            onClick={() => setEditRow(row)}
                          >
                            Edit
                          </button>
                        </td>
                      ) : null}
                      <td data-label="Status">
                        <span
                          className="scans-status-chip"
                          style={chip}
                          title={row.processPercent != null ? `${row.processPercent / 10} of 10 fingers entered` : undefined}
                        >
                          {row.processPercent != null ? `${row.processPercent}%` : row.status}
                        </span>
                      </td>

                      {activeSection === 'preprocess' ? (
                        <td data-label="Skip" className="col-center" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="scans-action-btn"
                            disabled={acting}
                            title="Send to Process without entering patterns; H.O enters them"
                            onClick={() => void runAction(row, 'skip', undefined, `Scan ${row.scanId} skipped to Process.`)}
                          >
                            Skip
                          </button>
                        </td>
                      ) : null}
                      {activeSection === 'download' ? (
                        <td data-label="Download" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="scans-action-btn"
                            disabled={acting}
                            onClick={() => void handleExcelDownload(row)}
                          >
                            Download as XL
                          </button>
                          {showViewData ? (
                            <button
                              type="button"
                              className="scans-action-btn"
                              style={{ marginLeft: spacing[2] }}
                              onClick={() => void handleViewData(row)}
                            >
                              View data
                            </button>
                          ) : null}
                        </td>
                      ) : null}

                      {activeSection === 'report' ? (
                        <>
                          <td data-label="Upload" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="scans-action-btn scans-action-export"
                              disabled={acting}
                              title={row.hasReportFile ? 'Replace the report PDF' : 'Upload the report PDF'}
                              onClick={() => pickReportFile(row)}
                            >
                              {row.hasReportFile ? 'Replace PDF' : 'Upload PDF'}
                            </button>
                            {row.reportFileName ? (
                              <span className="scans-table-meta" style={{ display: 'block', marginTop: 4, wordBreak: 'break-all' }} title="Uploaded report file">
                                {row.reportFileName}
                              </span>
                            ) : null}
                          </td>
                          <td data-label="Debit" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="scans-action-btn"
                              disabled={acting || row.reportBilled || !row.reportDebitAmount || !row.hasReportFile}
                              title={row.hasReportFile ? undefined : 'Upload the report PDF before debiting'}
                              onClick={() => setDebitTarget(row)}
                            >
                              {row.reportDebitAmount ? `Debit ${row.reportDebitAmount}` : 'Debit'}
                            </button>
                          </td>
                        </>
                      ) : null}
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
        )}
      </div>
      </>
      )}

      <ProcessScanModal
        open={Boolean(panelTarget)}
        mode={panelMode}
        record={panelProcessRecord}
        images={panelImages ?? undefined}
        imagesLoading={panelImagesLoading}
        onClose={() => setPanelTarget(null)}
        onDraftChange={saveDraft}
        onAccept={(record) => {
          const row = records.find((item) => item.scanId === record.scanId);
          if (row) void runAction(row, 'accept', actionPayloadFromProcess(record));
        }}
        onReject={(record) => {
          const row = records.find((item) => item.scanId === record.scanId);
          if (!row) return;
          void runAction(
            row,
            'reject',
            actionPayloadFromProcess(record),
            `Scan ${record.scanId} rejected in preprocess.`
          );
        }}
        onComplete={(record) => {
          const row = records.find((item) => item.scanId === record.scanId);
          if (!row) return;
          void runAction(row, 'complete', actionPayloadFromProcess(record));
        }}
        onReview={(record) => {
          const row = records.find((item) => item.scanId === record.scanId);
          if (row) void runAction(row, 'review', actionPayloadFromProcess(record), `Scan ${record.scanId} counts saved and moved to Review.`);
        }}
        onConfirmFlag={(record) => {
          const row = records.find((item) => item.scanId === record.scanId);
          if (row) void runAction(row, 'confirm_flag', actionPayloadFromProcess(record));
        }}
        onRejectReview={(record, reason) => {
          const row = records.find((item) => item.scanId === record.scanId);
          if (row) void runAction(row, 'reject', { reason: reason || undefined });
        }}
      />

      {editTarget ? (
        <HoEditScanModal
          row={editTarget}
          busy={acting}
          onClose={() => setEditRow(null)}
          onAccept={(changes) => {
            if (!changes.details && changes.cw === undefined) {
              setEditRow(null);
              return;
            }
            void runAction(editTarget, 'edit', changes, `Scan ${editTarget.scanId} client data updated.`).then((ok) => {
              if (ok) setEditRow(null);
            });
          }}
          onReject={(reason) => {
            void runAction(editTarget, 'reject', { reason: reason || undefined }).then((ok) => {
              if (ok) setEditRow(null);
            });
          }}
        />
      ) : null}

      {viewData ? (
        <div
          className="modal-overlay"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setViewData(null);
          }}
        >
          <div className="modal-panel" role="dialog" aria-modal="true" aria-label={`Sheet data for ${viewData.scanId}`} style={{ maxWidth: '96vw', width: 'auto' }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">View data · {viewData.scanId}</h2>
                <p className="modal-subtitle">What the Excel sheet fetches for this scan.</p>
              </div>
              <button type="button" className="btn-icon" aria-label="Close" onClick={() => setViewData(null)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="modal-body" style={{ overflowX: 'auto' }}>
              <table className="scans-table ho-scans-table">
                <thead>
                  <tr>
                    {viewData.headers.map((header) => (
                      <th key={header}>{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {viewData.rows.map((cells, rowIndex) => (
                    <tr key={rowIndex}>
                      {cells.map((cell, cellIndex) => (
                        <td key={cellIndex} data-label={viewData.headers[cellIndex]}>
                          {cell === '' ? '-' : cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      <HoDebitScanModal
        open={Boolean(debitTarget)}
        record={debitTarget}
        onClose={() => setDebitTarget(null)}
        onConfirm={(record) => {
          const amount = record.reportDebitAmount ?? 'billing';
          const billing = record.billingPercent ? `${record.billingPercent}%` : 'billing %';
          void runAction(
            record,
            'debit',
            undefined,
            isHeadOfficeScan(record)
              ? `Scan ${record.scanId} finished · head office scan, no report billing.`
              : `${amount} (${billing} of MRP) debited from the company ledger and from ${record.scanBy}'s balance.`,
          ).then((ok) => {
            if (ok) void refreshBinCount();
          });
        }}
      />

      {isAdmin && canProcess && !uploadTab ? (
        <>
          <button
            type="button"
            className="ho-recycle-fab"
            aria-label={`Recycle bin${binCount ? ` (${binCount})` : ''}`}
            title="Recycle bin"
            onClick={() => setBinOpen(true)}
          >
            <LuTrash2 size={22} aria-hidden="true" />
            {binCount ? <span className="ho-recycle-fab-badge">{binCount > 99 ? '99+' : binCount}</span> : null}
          </button>
          <HoRecycleBinModal open={binOpen} onClose={closeBin} onCountChange={setBinCount} />
        </>
      ) : null}

      <input
        ref={reportInputRef}
        type="file"
        accept="application/pdf,.pdf"
        style={{ display: 'none' }}
        onChange={(e) => void handleReportFile(e)}
      />
      {flagTip.tooltip}
    </section>
  );
}
