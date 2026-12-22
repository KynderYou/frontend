import { useEffect, useRef, useState } from 'react';
import {
  ApiError,
  createMlaScan,
  deleteMlaScan,
  getMyLedger,
  exportMlaScan,
  getMyFamilies,
  getMyMlaScans,
  getTraineeOptions,
  markPrintsDownloaded,
  verifyMlaScan,
  resolveMlaScanListImages,
  updateMlaScan,
} from '../../api';
import type { ScanFamily, TraineeOption } from '../../api';
import { colors, spacing, typography } from '../../styles/theme';
import { EmptyState } from '../common/EmptyState';
import { TopUpRequiredModal } from '../common/TopUpRequiredModal';
import { negativeBalanceMessage } from '../../utils/negativeBalance';
import { SkeletonTableCard } from '../common/Skeleton';
import { TablePager } from '../common/TablePager';
import { useToast } from '../common/ToastProvider';
import { TrashButton } from '../common/TrashButton';
import { useClientPagination } from '../../hooks/useClientPagination';
import { NotificationButton } from '../Layout/NotificationButton';
import { ProfileAvatarButton } from '../Layout/ProfileAvatarButton';
import { DeclarationModal } from './DeclarationModal';
import { EditScanModal } from './EditScanModal';
import { Chevron, ScanDetailsFields } from './ScanDetailsFields';
import {
  CLIENT_TYPE_FAMILY,
  CLIENT_TYPE_INDIVIDUAL,
  clientTypeOptions,
  normalizeClientType,
  missingScanDetails,
} from './scanDetails';
import { isTraineeLogin, useCurrentMember } from '../Auth/MemberContext';
import { isAdminRole } from '../../utils/roles';
import {
  extractClientFromZip,
  revokeScanZipImages,
  categoryToClientType,
  consentInZipForbiddenError,
  validateConsentFile,
  type ScanZipImage,
} from './extractClientFromZip';
import { VerifyScanModal } from './VerifyScanModal';
import { ScanImagesModal } from './ScanImagesModal';
import { FingerprintSheetModal } from './FingerprintSheetModal';
import { collectBlobUrls, detailsToUpdatePayload, mlaScanToRecord, revokeBlobUrls } from './scanApiMapper';
import {
  STATUS_REJECTED_BY_HO,
  type ScanDetails,
  type ScanRecord,
  type ScanRecordStatus,
} from './scanTypes';

const theme = colors.light;
const MLA_SCANS_PAGE_SIZE = 12;

type UploadClientForm = {
  scanId: string;
  clientType: string;
  referredBy: string;
  name: string;
  age: string;
  phone: string;
  gender: string;
  mrp: string;
  clientPrice?: string;
  referrerId?: number | null;
  hidePrice?: boolean;
  /** CW (Customer Waiting, urgent) tick box: admins get an alert as soon as the scan is uploaded. */
  cw?: boolean;
  /** Existing family this scan joins; unset with client type Family starts a new family. */
  familyId?: number;
};

const emptyClientForm: UploadClientForm = {
  scanId: '',
  clientType: '',
  referredBy: '',
  name: '',
  age: '',
  phone: '',
  gender: '',
  mrp: '',
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Older rows still carry the pre-rename statuses.
/** The server's reason (FastAPI `detail`), or '' when there is none. */
function apiDetail(err: unknown): string {
  if (!(err instanceof ApiError) || typeof err.body !== 'object' || err.body === null || !('detail' in err.body)) return '';
  const { detail } = err.body as { detail: unknown };
  return typeof detail === 'string' ? detail : '';
}

const isVerified = (status: string) => status === 'Verified' || status === 'QC checked';

function statusStyles(status: ScanRecordStatus | string) {
  if (status === 'Exported' || isVerified(status)) {
    return { color: theme.success, background: theme['success-bg'] };
  }
  if (status === 'To be verified' || status === 'Consent to be verified') {
    return { color: theme.primary, background: theme['primary-soft'] };
  }
  if (status === 'Processing') return { color: theme.warning, background: theme['warning-bg'] };
  if (status === STATUS_REJECTED_BY_HO) return { color: theme.error, background: theme['error-bg'] };
  return { color: theme['text-secondary'], background: theme['bg-muted'] };
}

/** Export shows only once the fingerprints were downloaded from the Scan ID. */
function canExport(record: ScanRecord) {
  return record.detailsSaved && !record.exported && isVerified(record.status) && Boolean(record.printsDownloaded);
}

function needsVerify(record: ScanRecord) {
  return !record.exported && !isVerified(record.status);
}

function exportBlockedReason(record: ScanRecord) {
  if (isVerified(record.status)) {
    if (!record.detailsSaved) return 'Complete scan details before exporting';
    return 'Send to HO process scan';
  }
  if (!record.detailsSaved) return 'Complete scan details, then click the Scan Id to verify before exporting';
  return 'Click the Scan Id to verify before exporting';
}

type ScansMlaPageProps = {
  /** Rendered as the Upload Scan tab of the Scans page, which owns the page header. */
  embedded?: boolean;
  onOpenMobileMenu?: () => void;
  onOpenProfile?: () => void;
  onOpenLedger?: () => void;
};

export function ScansMlaPage({ embedded = false, onOpenMobileMenu, onOpenProfile, onOpenLedger }: ScansMlaPageProps) {
  const { showSuccess, showError } = useToast();
  const currentMember = useCurrentMember();
  const isTrainee = isTraineeLogin(currentMember);
  const isMentor = currentMember?.role === 'Mentor';
  const [file, setFile] = useState<File | null>(null);
  const [consentFile, setConsentFile] = useState<File | null>(null);
  const [consentPreviewUrl, setConsentPreviewUrl] = useState<string | null>(null);
  const [consentOk, setConsentOk] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [consentChecking, setConsentChecking] = useState(false);
  const [clientForm, setClientForm] = useState<UploadClientForm>(emptyClientForm);
  const [, setExtractedImages] = useState<ScanZipImage[]>([]);
  const [records, setRecords] = useState<ScanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [extractNotice, setExtractNotice] = useState<string | null>(null);
  const [extractOk, setExtractOk] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadPhase, setUploadPhase] = useState<'idle' | 'reading' | 'uploading'>('idle');
  const [declarationOpen, setDeclarationOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ScanRecord | null>(null);
  const [viewingImages, setViewingImages] = useState<ScanRecord | null>(null);
  const [consentViewerOpen, setConsentViewerOpen] = useState(false);
  const [qcRecord, setQcRecord] = useState<ScanRecord | null>(null);
  const [sheetRecord, setSheetRecord] = useState<ScanRecord | null>(null);
  const [referralOptions, setReferralOptions] = useState<TraineeOption[]>([]);
  const [families, setFamilies] = useState<ScanFamily[]>([]);
  const [topUpMessage, setTopUpMessage] = useState<string | null>(null);
  /** Export refused because the ledger can't cover this report's billing. */
  const [exportBalanceMessage, setExportBalanceMessage] = useState<string | null>(null);
  /** The scan whose export is in flight: blocks a second click while the first is on its way. */
  const [exportingId, setExportingId] = useState<string | null>(null);
  /** Ledger that pays for uploads (own for Mentor/MLA; mentor's for Consultant). */
  const [uploadGateBalance, setUploadGateBalance] = useState<number | null>(null);
  const [walletChecked, setWalletChecked] = useState(false);
  const [checkingBalance, setCheckingBalance] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const consentInputRef = useRef<HTMLInputElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const extractRequestId = useRef(0);
  const consentRequestId = useRef(0);
  const blobUrlsRef = useRef<string[]>([]);

  const replaceRecords = (next: ScanRecord[]) => {
    // Revoke only URLs the new list dropped: unchanged rows keep theirs (revoking all left images blank).
    const kept = collectBlobUrls(next);
    revokeBlobUrls(blobUrlsRef.current.filter((url) => !kept.includes(url)));
    blobUrlsRef.current = kept;
    setRecords(next);
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getMyMlaScans()
      .then(async (scans) => {
        if (cancelled) return;
        const resolved = await resolveMlaScanListImages(scans);
        if (cancelled) return;
        replaceRecords(resolved.map(mlaScanToRecord));
        setLoadError('');
      })
      .catch(() => {
        if (!cancelled) setLoadError('Unable to load scans.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    getMyFamilies()
      .then((list) => {
        if (!cancelled) setFamilies(list);
      })
      .catch(() => {
        if (!cancelled) setFamilies([]);
      });

    getTraineeOptions()
      .then((options) => {
        if (!cancelled) setReferralOptions(options);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      revokeBlobUrls(blobUrlsRef.current);
      blobUrlsRef.current = [];
    };
  }, []);

  useEffect(
    () => () => {
      if (consentPreviewUrl) URL.revokeObjectURL(consentPreviewUrl);
    },
    [consentPreviewUrl],
  );

  /** Surface the same top-up dialog when the billed ledger is already negative; disable upload until topped up. */
  useEffect(() => {
    if (isAdminRole(currentMember?.role)) {
      setUploadGateBalance(0);
      setWalletChecked(true);
      return;
    }
    let cancelled = false;
    setWalletChecked(false);
    getMyLedger()
      .then((ledger) => {
        if (cancelled) return;
        const gate =
          ledger.upload_gate_balance != null ? ledger.upload_gate_balance : (ledger.available_balance ?? 0);
        setUploadGateBalance(gate);
        setWalletChecked(true);
        if (gate < 0) {
          setTopUpMessage(
            isTrainee
              ? `Your mentor's ledger balance is −₹${Math.abs(Math.round(gate)).toLocaleString('en-IN')}. Scan uploads are on hold until they top up.`
              : negativeBalanceMessage(gate),
          );
        }
      })
      .catch(() => {
        if (!cancelled) setWalletChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [currentMember?.role, isTrainee]);

  const walletBlocked = walletChecked && uploadGateBalance !== null && uploadGateBalance < 0;
  const uploadBlockedTitle = walletBlocked
    ? isTrainee
      ? "Your mentor's ledger balance is negative · ask them to top up before uploading"
      : 'Your ledger balance is negative · top up to upload'
    : undefined;

  const isFamily = clientForm.clientType === CLIENT_TYPE_FAMILY;
  const selectedFamily = isFamily ? families.find((f) => f.family_id === clientForm.familyId) : undefined;
  /** A family member reuses the family's consent form, so no consent card is needed. */
  const usesFamilyConsent = Boolean(selectedFamily?.has_consent) && !consentFile;
  const consentReady = usesFamilyConsent || (Boolean(consentFile) && consentOk);
  const pickFamily = (familyId: number | undefined) => {
    const family = families.find((f) => f.family_id === familyId);
    setClientForm((prev) => ({
      ...prev,
      familyId,
      ...(family ? { phone: family.phone, referredBy: family.referred_by || prev.referredBy, mrp: family.mrp } : {}),
    }));
  };

  const missingDetails = missingScanDetails(clientForm);
  const clientComplete = missingDetails.length === 0;
  const missingForUpload = [
    !file ? 'Scan package' : !extractOk ? 'a valid scan package' : null,
    consentReady ? null : !consentFile ? 'Consent card' : 'a valid consent card',
    ...missingDetails,
  ].filter(Boolean);
  const submitHint = walletBlocked
    ? uploadBlockedTitle
    : extracting || consentChecking
      ? 'Checking your files…'
      : missingForUpload.length > 0
        ? `Fill in before uploading: ${missingForUpload.join(', ')}`
        : undefined;

  const canSubmit =
    Boolean(file) &&
    extractOk &&
    consentReady &&
    clientComplete &&
    !extracting &&
    !consentChecking &&
    !walletBlocked;
  const zipMessage = extracting ? null : (error ?? extractNotice);
  const zipVerdict: 'ok' | 'fail' | null = zipMessage ? (extractOk && !error ? 'ok' : 'fail') : null;
  const consentVerdict: 'ok' | 'fail' | null = consentChecking
    ? null
    : consentError
      ? 'fail'
      : consentOk
        ? 'ok'
        : null;
  const clearConsent = () => {
    setConsentViewerOpen(false);
    consentRequestId.current += 1;
    setConsentFile(null);
    setConsentOk(false);
    setConsentError(null);
    setConsentChecking(false);
    setConsentPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (consentInputRef.current) consentInputRef.current.value = '';
  };

  const pickConsent = async (next: File | null) => {
    setConsentError(null);
    setConsentOk(false);
    if (!next) {
      clearConsent();
      return;
    }
    const requestId = ++consentRequestId.current;
    setConsentChecking(true);
    setConsentFile(next);
    // Preview the card, unless that would cover a scan-package problem the user needs to see.
    setConsentViewerOpen(!(file && !extractOk));
    setConsentPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(next);
    });
    try {
      const rejection = await validateConsentFile(next);
      if (requestId !== consentRequestId.current) return;
      if (rejection) {
        setConsentOk(false);
        setConsentError(rejection);
        return;
      }
      setConsentOk(true);
      setConsentError(null);
    } catch {
      if (requestId !== consentRequestId.current) return;
      setConsentOk(false);
      setConsentError('Could not read this consent card image.');
    } finally {
      if (requestId === consentRequestId.current) setConsentChecking(false);
    }
  };

  const pickFile = async (next: File | null) => {
    setError(null);
    setExtractNotice(null);
    setExtractOk(false);
    if (!next) {
      setFile(null);
      return;
    }
    const isZip =
      next.name.toLowerCase().endsWith('.zip') ||
      next.type === 'application/zip' ||
      next.type === 'application/x-zip-compressed';
    if (!isZip) {
      setFile(null);
      setClientForm(emptyClientForm);
      setError('Please choose a valid scan package.');
      return;
    }

    setFile(next);
    setClientForm(emptyClientForm);
    setExtracting(true);
    setUploadPhase('reading');
    setUploadProgress(8);
    const requestId = ++extractRequestId.current;

    try {
      setUploadProgress(28);
      const { data, images, foundAny, fileCount } = await extractClientFromZip(next);
      if (requestId !== extractRequestId.current) return;
      setUploadProgress(72);

      const consentInZip = await consentInZipForbiddenError(images);
      if (requestId !== extractRequestId.current) return;
      setExtractedImages((prev) => {
        revokeScanZipImages(prev);
        return images;
      });

      setClientForm({
        ...emptyClientForm,
        scanId: data.scanId,
        name: data.name,
        phone: data.phone,
        clientType: normalizeClientType(data.clientType || categoryToClientType(data.category) || CLIENT_TYPE_INDIVIDUAL),
        referredBy: 'SELF',
      });

      if (consentInZip) {
        setExtractOk(false);
        setExtractNotice(consentInZip);
        setError(consentInZip);
        return;
      }

      if (foundAny) {
        setExtractOk(true);
        const imageNote =
          images.length > 0 ? ` ${images.length} fingerprint image${images.length === 1 ? '' : 's'} found.` : '';
        setExtractNotice(`Client data extracted.${imageNote}`);
      } else {
        setExtractOk(false);
        const imageNote =
          images.length > 0 ? ` Found ${images.length} image(s), but client data could not be read.` : '';
        setExtractNotice(
          fileCount > 0
            ? `Could not read client data from this scan package.${imageNote}`
            : 'This scan package is empty.'
        );
      }
    } catch {
      if (requestId !== extractRequestId.current) return;
      setClientForm(emptyClientForm);
      setExtractedImages((prev) => {
        revokeScanZipImages(prev);
        return [];
      });
      setError('Could not read client data from this scan package.');
    } finally {
      if (requestId === extractRequestId.current) {
        setExtracting(false);
        setUploadProgress(100);
        window.setTimeout(() => {
          if (extractRequestId.current === requestId) {
            setUploadPhase('idle');
            setUploadProgress(0);
          }
        }, 400);
      }
    }
  };

  const clearFile = () => {
    extractRequestId.current += 1;
    setFile(null);
    setError(null);
    setExtractNotice(null);
    setExtractOk(false);
    setExtracting(false);
    setUploadPhase('idle');
    setUploadProgress(0);
    setClientForm(emptyClientForm);
    setExtractedImages((prev) => {
      revokeScanZipImages(prev);
      return [];
    });
    if (inputRef.current) inputRef.current.value = '';
  };

  const resetForm = () => {
    clearFile();
    clearConsent();
  };

  const handleSubmit = async () => {
    if (!canSubmit || !file || submitting) return;
    setSubmitting(true);
    setError(null);
    setUploadPhase('uploading');
    setUploadProgress(12);
    try {
      setUploadProgress(45);
      const created = await createMlaScan(file, usesFamilyConsent ? null : consentFile, {
        client_name: clientForm.name.trim(),
        age: clientForm.age.trim(),
        phone: clientForm.phone.trim(),
        gender: clientForm.gender,
        client_type: clientForm.clientType.trim() || CLIENT_TYPE_INDIVIDUAL,
        referred_by: clientForm.referredBy,
        referrer_id: clientForm.referrerId ?? null,
        mrp: clientForm.mrp.trim(),
        client_price: clientForm.clientPrice?.trim() ?? '',
        cw: Boolean(clientForm.cw),
        hide_price: Boolean(clientForm.hidePrice),
        family_id: isFamily ? clientForm.familyId : undefined,
      });
      setUploadProgress(82);
      const resolved = await resolveMlaScanListImages([created]);
      setUploadProgress(100);
      replaceRecords([mlaScanToRecord(resolved[0]), ...records]);
      if (created.duplicate_of) {
        showError(
          `This looks like scan ${created.duplicate_of}, uploaded earlier. If it was uploaded by mistake, delete ${created.scan_code}.`,
        );
      }
      if (isFamily) getMyFamilies().then(setFamilies).catch(() => {});
      setExtractedImages([]);
      resetForm();
      setDeclarationOpen(false);
      tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      const detail = apiDetail(err);
      if (err instanceof ApiError && err.status === 403 && /balance/i.test(detail)) {
        setDeclarationOpen(false);
        setTopUpMessage(detail);
        setUploadGateBalance(-1);
        setWalletChecked(true);
      } else if (err instanceof ApiError && detail) {
        setError(detail);
      } else {
        setError('Could not upload scan. Check your connection and try again.');
      }
    } finally {
      setSubmitting(false);
      setUploadPhase('idle');
      setUploadProgress(0);
    }
  };

  /** Uploads are refused while the billed ledger is negative; ₹0 is fine. */
  const openDeclaration = async () => {
    if (!canSubmit || submitting || checkingBalance || walletBlocked) return;
    if (isAdminRole(currentMember?.role)) {
      setDeclarationOpen(true);
      return;
    }
    setCheckingBalance(true);
    try {
      const ledger = await getMyLedger();
      const gate =
        ledger.upload_gate_balance != null ? ledger.upload_gate_balance : (ledger.available_balance ?? 0);
      setUploadGateBalance(gate);
      if (gate < 0) {
        setTopUpMessage(
          isTrainee
            ? `Your mentor's ledger balance is −₹${Math.abs(Math.round(gate)).toLocaleString('en-IN')}. Scan uploads are on hold until they top up.`
            : negativeBalanceMessage(gate),
        );
        return;
      }
    } catch {
      // The server enforces the same rule on upload.
    } finally {
      setCheckingBalance(false);
    }
    setDeclarationOpen(true);
  };

  const handleSaveDetails = async (details: ScanDetails) => {
    if (!editingRecord) return;
    const scanId = Number(editingRecord.id);
    if (Number.isNaN(scanId)) return;
    try {
      const updated = await updateMlaScan(scanId, detailsToUpdatePayload(details));
      const resolved = await resolveMlaScanListImages([updated]);
      const nextRecord = mlaScanToRecord(resolved[0]);
      replaceRecords(records.map((row) => (row.id === editingRecord.id ? nextRecord : row)));
      setEditingRecord(null);
    } catch {
      setError('Could not save scan details.');
    }
  };

  const handlePrintsDownloaded = async (record: ScanRecord | null) => {
    if (!record || record.printsDownloaded) return;
    try {
      const updated = await markPrintsDownloaded(Number(record.id));
      replaceRecords(records.map((r) => (r.id === record.id ? { ...r, printsDownloaded: Boolean(updated.prints_downloaded) } : r)));
    } catch {
      showError('Could not record the fingerprint download. Download it again to unlock Export.');
    }
  };

  const handleExport = async (record: ScanRecord) => {
    if (!canExport(record) || exportingId) return;
    const scanId = Number(record.id);
    if (Number.isNaN(scanId)) return;
    setExportingId(record.id);
    try {
      await exportMlaScan(scanId);
      replaceRecords(records.filter((row) => row.id !== record.id));
      showSuccess(`Scan ${record.scanId} exported to HO.`);
    } catch (err) {
      const detail = apiDetail(err);
      if (err instanceof ApiError && err.status === 403 && /balance/i.test(detail)) {
        setExportBalanceMessage(detail);
      } else if (err instanceof ApiError && err.status === 404) {
        // Already exported (e.g. an earlier click whose reply came late): it has left this list.
        replaceRecords(records.filter((row) => row.id !== record.id));
        showSuccess(`Scan ${record.scanId} was already exported to HO.`);
      } else {
        showError(detail || 'Export failed. Check your connection and try again.');
      }
    } finally {
      setExportingId(null);
    }
  };

  const applyUpdatedScan = async (updated: Awaited<ReturnType<typeof verifyMlaScan>>) => {
    const resolved = await resolveMlaScanListImages([updated]);
    const nextRecord = mlaScanToRecord(resolved[0]);
    replaceRecords(records.map((row) => (row.id === nextRecord.id ? nextRecord : row)));
    setViewingImages((current) => (current?.id === nextRecord.id ? nextRecord : current));
    return nextRecord;
  };

  const handleVerify = async (record: ScanRecord) => {
    const scanId = Number(record.id);
    if (Number.isNaN(scanId)) return;
    try {
      const updated = await verifyMlaScan(scanId);
      await applyUpdatedScan(updated);
      setQcRecord(null);
      showSuccess(`${record.scanId} verified.`);
    } catch (err) {
      showError(apiDetail(err) || 'Could not verify the scan.');
    }
  };

  const handleDelete = async (id: string) => {
    const scanId = Number(id);
    if (Number.isNaN(scanId)) return;
    try {
      await deleteMlaScan(scanId);
      const row = records.find((r) => r.id === id);
      if (row?.fileUrl?.startsWith('blob:')) URL.revokeObjectURL(row.fileUrl);
      revokeScanZipImages(row?.images);
      replaceRecords(records.filter((r) => r.id !== id));
      if (editingRecord?.id === id) setEditingRecord(null);
    } catch {
      setError('Could not delete scan.');
    }
  };

  const listPagination = useClientPagination(records, MLA_SCANS_PAGE_SIZE, records.length);
  const rowOffset = (listPagination.page - 1) * listPagination.pageSize;

  const Wrapper = embedded ? 'div' : 'section';

  return (
    <Wrapper className={embedded ? undefined : 'page-section'}>
      {embedded ? null : (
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
            Upload Scan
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
      )}

      {loadError ? (
        <p role="alert" style={{ marginBottom: spacing[4], color: theme.error, fontSize: 14 }}>
          {loadError}
        </p>
      ) : null}

      <div className="dash-card scans-upload-card" style={{ marginBottom: spacing[4] }}>
        <input
          ref={inputRef}
          type="file"
          accept=".zip,application/zip,application/x-zip-compressed"
          style={{ display: 'none' }}
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
        />
        <input
          ref={consentInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          style={{ display: 'none' }}
          onChange={(e) => {
            // A cancelled picker reports no file; keep the current card instead of clearing it.
            const next = e.target.files?.[0];
            if (next) void pickConsent(next);
          }}
        />

        <div className="scans-card-head">
          <div>
            <h2 className="scans-card-title">Upload scans</h2>
            {walletBlocked ? <p className="scans-card-sub">{uploadBlockedTitle}</p> : null}
          </div>
          <span className="scans-card-meta">Scan package + consent</span>
        </div>

        <div className={`scans-upload-grid${walletBlocked ? ' is-upload-blocked' : ''}`}>
          <section className="scans-upload-panel scans-upload-files">
            <div className="scans-step-head">
              <div>
                <h3 className="scans-step-title">Scan package<span className="form-required" aria-hidden="true">*</span></h3>
              </div>
            </div>
            <button
              type="button"
              className={`scans-dropzone${file ? ' has-file' : ''}${zipVerdict ? ` is-${zipVerdict}` : ''}`}
              disabled={walletBlocked}
              title={uploadBlockedTitle}
              onClick={() => {
                if (walletBlocked) {
                  setTopUpMessage(
                    isTrainee
                      ? `Your mentor's ledger balance is −₹${Math.abs(Math.round(uploadGateBalance ?? 0)).toLocaleString('en-IN')}. Scan uploads are on hold until they top up.`
                      : negativeBalanceMessage(uploadGateBalance ?? 0),
                  );
                  return;
                }
                inputRef.current?.click();
              }}
            >
              {zipVerdict ? (
                <span className="scans-dropzone-verdict" role="img" aria-label={zipVerdict === 'ok' ? 'Valid package' : 'Invalid package'}>
                  {zipVerdict === 'ok' ? '👍' : '👎'}
                </span>
              ) : (
                <span className="scans-dropzone-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 16V4" />
                    <path d="m6 10 6-6 6 6" />
                    <path d="M4 20h16" />
                  </svg>
                </span>
              )}
              <span className="scans-dropzone-label">
                {extracting ? 'Reading scan package…' : file ? 'Scan package selected' : 'Choose scan package'}
              </span>
              <span className="scans-dropzone-meta">
                {extracting
                  ? 'Extracting client data from package document'
                  : file
                    ? formatBytes(file.size)
                    : 'Click to browse'}
              </span>
              {zipMessage ? (
                <span className={`scans-dropzone-message is-${zipVerdict}`} role="status" aria-live="polite">
                  {zipMessage}
                </span>
              ) : null}
              {file && (
                <span
                  role="button"
                  tabIndex={0}
                  className="scans-file-clear"
                  onClick={(e) => {
                    e.stopPropagation();
                    clearFile();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      clearFile();
                    }
                  }}
                >
                  Remove file
                </span>
              )}
            </button>

            <div className="scans-step-head" style={{ marginTop: 4 }}>
              <div>
                <h3 className="scans-step-title">
                  Consent card
                  {selectedFamily?.has_consent ? null : <span className="form-required" aria-hidden="true">*</span>}
                </h3>
                {selectedFamily?.has_consent ? (
                  <p className="scans-step-hint">
                    Using the family consent form from {selectedFamily.name} · {selectedFamily.scan_code}. Upload one only to replace it.
                  </p>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              className={`scans-dropzone scans-dropzone-consent${consentFile ? ' has-file' : ''}${consentVerdict ? ` is-${consentVerdict}` : ''}`}
              disabled={walletBlocked}
              title={uploadBlockedTitle}
              onClick={() => {
                if (walletBlocked) {
                  setTopUpMessage(
                    isTrainee
                      ? `Your mentor's ledger balance is −₹${Math.abs(Math.round(uploadGateBalance ?? 0)).toLocaleString('en-IN')}. Scan uploads are on hold until they top up.`
                      : negativeBalanceMessage(uploadGateBalance ?? 0),
                  );
                  return;
                }
                consentInputRef.current?.click();
              }}
            >
              {consentVerdict ? (
                <span
                  className="scans-dropzone-verdict"
                  role="img"
                  aria-label={consentVerdict === 'ok' ? 'Valid consent card' : 'Invalid consent card'}
                >
                  {consentVerdict === 'ok' ? '👍' : '👎'}
                </span>
              ) : consentPreviewUrl ? (
                <img className="scans-consent-thumb" src={consentPreviewUrl} alt="" />
              ) : (
                <span className="scans-dropzone-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="4" y="3" width="16" height="18" rx="2" />
                    <path d="M8 8h8M8 12h8M8 16h5" />
                  </svg>
                </span>
              )}
              <span className="scans-dropzone-label">
                {consentChecking ? 'Checking consent…' : consentFile ? 'Consent card selected' : 'Choose consent card'}
              </span>
              <span className="scans-dropzone-meta">
                {consentChecking
                  ? 'Checking file size…'
                  : consentFile
                    ? formatBytes(consentFile.size)
                    : 'Click to browse · minimum 50 KB'}
              </span>
              {consentError ? (
                <span className="scans-dropzone-message is-fail" role="status" aria-live="polite">
                  {consentError}
                </span>
              ) : consentOk ? (
                <span className="scans-dropzone-message is-ok" role="status" aria-live="polite">
                  Consent card accepted.
                </span>
              ) : null}
              {consentFile && (
                <span
                  role="button"
                  tabIndex={0}
                  className="scans-file-clear"
                  onClick={(e) => {
                    e.stopPropagation();
                    clearConsent();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      clearConsent();
                    }
                  }}
                >
                  Remove file
                </span>
              )}
            </button>

            {consentPreviewUrl && !consentChecking ? (
              <button
                type="button"
                className="btn-pill-secondary scans-upload-preview-btn"
                onClick={() => setConsentViewerOpen(true)}
              >
                View consent form
              </button>
            ) : null}
            {consentViewerOpen && consentPreviewUrl ? (
              // Non-modal: covers only the files column so the client details stay editable beside it.
              <div
                className="scans-consent-viewer"
                role="dialog"
                aria-label="Consent form"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setConsentViewerOpen(false);
                }}
              >
                <div className="scans-consent-viewer-head">
                  <span className="scans-step-title">Consent form</span>
                  <button
                    type="button"
                    className="scans-consent-viewer-close"
                    aria-label="Close"
                    autoFocus
                    onClick={() => setConsentViewerOpen(false)}
                  >
                    ×
                  </button>
                </div>
                <a className="scans-consent-viewer-body" href={consentPreviewUrl} target="_blank" rel="noreferrer" title="Open full size">
                  <img src={consentPreviewUrl} alt="Consent form" />
                </a>
                {consentError ? <span className="scans-dropzone-message is-fail">{consentError}</span> : null}
                <div className="scans-consent-viewer-actions">
                  <button type="button" className="btn-pill-secondary" onClick={() => consentInputRef.current?.click()}>
                    Replace
                  </button>
                </div>
              </div>
            ) : null}
            {uploadPhase !== 'idle' ? (
              <div className="scans-upload-progress" role="status" aria-live="polite">
                <div className="scans-upload-progress-meta">
                  <span>
                    {uploadPhase === 'reading' ? 'Reading package…' : 'Uploading scan…'}
                  </span>
                  <span>{Math.min(100, Math.round(uploadProgress))}%</span>
                </div>
                <div className="scans-upload-progress-track" aria-hidden="true">
                  <span
                    className={`scans-upload-progress-fill${uploadPhase === 'reading' ? ' is-indeterminate' : ''}`}
                    style={{ width: `${Math.min(100, Math.max(uploadProgress, 6))}%` }}
                  />
                </div>
              </div>
            ) : null}
          </section>

          <section className="scans-upload-panel">
            <div className="scans-step-head">
              <div>
                <h3 className="scans-step-title">Client data</h3>
                {extracting ? <p className="scans-step-hint">Reading scan package…</p> : null}
              </div>
            </div>
            <ScanDetailsFields
              className="scans-client-fields"
              scanId={clientForm.scanId}
              hideScanId
              value={clientForm}
              onChange={(details) => setClientForm((prev) => ({ ...prev, ...details }))}
              referralOptions={referralOptions}
              disabled={walletBlocked || !file || extracting}
              hideReferredBy={isTrainee}
            >
              <label className="form-field">
                <span className="form-label">Type</span>
                <div className="form-select-wrap">
                  <select
                    className="form-input form-select"
                    value={clientForm.clientType || CLIENT_TYPE_INDIVIDUAL}
                    onChange={(e) =>
                      setClientForm((prev) => ({ ...prev, clientType: e.target.value, familyId: undefined }))
                    }
                    disabled={walletBlocked || !file || extracting}
                  >
                    {clientTypeOptions.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                  <Chevron />
                </div>
              </label>
              {isFamily ? (
                <label className="form-field">
                  <span className="form-label">Family</span>
                  <div className="form-select-wrap">
                    <select
                      className="form-input form-select"
                      value={clientForm.familyId ?? ''}
                      onChange={(e) => pickFamily(e.target.value ? Number(e.target.value) : undefined)}
                      disabled={walletBlocked || !file || extracting}
                    >
                      <option value="">New family</option>
                      {families.map((f) => (
                        <option key={f.family_id} value={f.family_id}>
                          {f.name || 'Unnamed'} · {f.scan_code} ({f.members} {f.members === 1 ? 'member' : 'members'})
                        </option>
                      ))}
                    </select>
                    <Chevron />
                  </div>
                </label>
              ) : null}
            </ScanDetailsFields>
            <label className="qc-consent-agree" style={{ marginTop: spacing[3] }}>
              <input
                type="checkbox"
                checked={Boolean(clientForm.cw)}
                onChange={(e) => setClientForm((prev) => ({ ...prev, cw: e.target.checked }))}
                disabled={walletBlocked || !file || extracting}
              />
              <span>CW · notify the admins as soon as this scan is uploaded</span>
            </label>
          </section>
        </div>

        <div className="scans-upload-footer scans-upload-footer-end">
          {/* Hint sits on a wrapper: browsers don't reliably show a disabled button's own title. */}
          <span title={submitHint} style={{ display: 'inline-flex' }}>
          <button
            type="button"
            className="btn-pill-primary scans-submit-btn"
            disabled={walletBlocked ? false : !canSubmit || submitting || checkingBalance}
            onClick={() => {
              if (walletBlocked) {
                setTopUpMessage(
                  isTrainee
                    ? `Your mentor's ledger balance is −₹${Math.abs(Math.round(uploadGateBalance ?? 0)).toLocaleString('en-IN')}. Scan uploads are on hold until they top up.`
                    : negativeBalanceMessage(uploadGateBalance ?? 0),
                );
                return;
              }
              void openDeclaration();
            }}
          >
            {submitting ? 'Uploading…' : walletBlocked ? 'Top up to upload' : 'Submit scan'}
          </button>
          </span>
        </div>
      </div>

      <div ref={tableRef} className="dash-card scans-table-card" style={{ width: '100%' }}>
        <div className="scans-card-head">
          <div>
            <h2 className="scans-card-title">Uploaded scans</h2>
          </div>
          <span className="scans-card-meta">{records.length}</span>
        </div>

        <div className="scans-table-wrap">
          {loading ? (
            <SkeletonTableCard rows={8} columns={7} />
          ) : records.length === 0 ? (
            <EmptyState
              title="No scans uploaded yet"
              description="Upload a scan package and consent card above to add your first scan."
            />
          ) : (
          <>
          <table className="scans-table">
            <thead>
              <tr>
                <th>Sno</th>
                <th>Scan Id</th>
                <th>Name</th>
                <th>Gender</th>
                {isMentor ? <th>Uploaded by</th> : null}
                <th className="col-center">Status</th>
                <th className="col-center">Export</th>
                <th className="col-center">Edit</th>
                <th className="col-center">Delete</th>
              </tr>
            </thead>
            <tbody>
              {listPagination.pageItems.map((row, index) => {
                const chip = statusStyles(row.status);
                const exportReady = canExport(row);
                return (
                  <tr key={row.id}>
                    <td data-label="Sno">{rowOffset + index + 1}</td>
                    <td data-label="Scan Id">
                      <button
                        type="button"
                        className="scans-table-link"
                        title="View centre prints of all fingers"
                        onClick={() => setSheetRecord(row)}
                      >
                        {row.scanId}
                      </button>
                      {row.duplicateOf ? (
                        <span className="scan-duplicate-flag" title="Same fingerprint files as an earlier upload">
                          Possible duplicate of {row.duplicateOf}
                        </span>
                      ) : null}
                    </td>
                    <td data-label="Name">{row.details.name || '-'}</td>
                    <td data-label="Gender">{row.details.gender || '-'}</td>
                    {isMentor ? (
                      <td data-label="Uploaded by">
                        {row.uploadedBy ? (
                          <span title="Uploaded by your consultant">{row.uploadedBy} · Consultant</span>
                        ) : (
                          <span className="scans-table-meta">You</span>
                        )}
                      </td>
                    ) : null}
                    <td data-label="Status">
                      {needsVerify(row) ? (
                        <button
                          type="button"
                          className="scans-status-chip"
                          style={{ ...chip, border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}
                          title="Verify fingerprints"
                          onClick={() => setQcRecord(row)}
                        >
                          {row.status}
                        </button>
                      ) : (
                        <span className="scans-status-chip" style={chip}>
                          {row.status}
                        </span>
                      )}
                    </td>
                    <td data-label="Export">
                      {row.printsDownloaded || row.exported ? (
                      <button
                        type="button"
                        className={`scans-action-btn scans-action-export${exportReady ? '' : ' is-disabled'}`}
                        disabled={!exportReady || exportingId !== null}
                        aria-disabled={!exportReady}
                        aria-busy={exportingId === row.id}
                        title={exportReady ? 'Send to HO process scan' : exportBlockedReason(row)}
                        onClick={() => {
                          if (!exportReady) return;
                          void handleExport(row);
                        }}
                      >
                        {exportingId === row.id ? 'Exporting…' : 'Export'}
                      </button>
                      ) : null}
                    </td>
                    <td data-label="Edit">
                      <button
                        type="button"
                        className="scans-action-btn"
                        onClick={() => setEditingRecord(row)}
                      >
                        Edit
                      </button>
                    </td>
                    <td data-label="Delete">
                      <TrashButton
                        label="Delete scan"
                        onClick={() => handleDelete(row.id)}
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
          </>
          )}
        </div>
      </div>

      <DeclarationModal
        open={declarationOpen}
        onClose={() => setDeclarationOpen(false)}
        onAccept={handleSubmit}
      />
      {editingRecord && (
        <EditScanModal
          open={Boolean(editingRecord)}
          scanId={editingRecord.scanId}
          initial={editingRecord.details}
          referralOptions={referralOptions}
          onClose={() => setEditingRecord(null)}
          onSave={handleSaveDetails}
          hideReferredBy={isTrainee}
        />
      )}
      <ScanImagesModal
        open={Boolean(viewingImages)}
        record={viewingImages}
        onClose={() => setViewingImages(null)}
      />
      <FingerprintSheetModal
        open={Boolean(sheetRecord)}
        scanId={sheetRecord?.scanId ?? ''}
        name={sheetRecord?.details.name ?? ''}
        images={sheetRecord?.images ?? []}
        onClose={() => setSheetRecord(null)}
        onDownloaded={() => void handlePrintsDownloaded(sheetRecord)}
      />
      <VerifyScanModal
        key={qcRecord?.id ?? 'closed'}
        record={qcRecord}
        onClose={() => setQcRecord(null)}
        onConfirm={handleVerify}
      />
      <TopUpRequiredModal
        message={topUpMessage}
        onClose={() => setTopUpMessage(null)}
        onTopUp={isTrainee ? undefined : onOpenLedger}
      />
      <TopUpRequiredModal
        message={exportBalanceMessage}
        subtitle="Your ledger balance is low"
        onClose={() => setExportBalanceMessage(null)}
        onTopUp={isTrainee ? undefined : onOpenLedger}
      />
    </Wrapper>
  );
}
