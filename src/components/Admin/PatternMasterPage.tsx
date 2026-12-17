import { useCallback, useEffect, useState } from 'react';
import { ApiError, getPatternMaster, updatePatternScore } from '../../api';
import type { PatternScore } from '../../api/types';
import { colors, spacing, typography } from '../../styles/theme';
import { isSuperAdminRole } from '../../utils/roles';
import { useCurrentMember } from '../Auth/MemberContext';
import { EmptyState } from '../common/EmptyState';
import { useToast } from '../common/ToastProvider';
import { NotificationButton } from '../Layout/NotificationButton';
import { ProfileAvatarButton } from '../Layout/ProfileAvatarButton';

const theme = colors.light;

type PatternMasterPageProps = {
  onOpenMobileMenu?: () => void;
  onOpenProfile?: () => void;
};

type Edit = { fpars: string; result: string };

const toText = (value: number | null) => (value == null ? '' : String(value));
const toValue = (text: string) => (text.trim() === '' ? null : Number(text));

function apiErrorDetail(err: unknown, fallback: string) {
  const detail = err instanceof ApiError ? (err.body as { detail?: unknown } | null)?.detail : null;
  return typeof detail === 'string' ? detail : fallback;
}

/** FPARS / RESULT per sub pattern for the Excel export. Admins view; the Super Admin edits. */
export function PatternMasterPage({ onOpenMobileMenu, onOpenProfile }: PatternMasterPageProps) {
  const { showSuccess, showError } = useToast();
  const canEdit = isSuperAdminRole(useCurrentMember()?.role);
  const [rows, setRows] = useState<PatternScore[]>([]);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const data = await getPatternMaster(signal);
      setRows(data);
      setEdits(Object.fromEntries(data.map((r) => [r.sub_pattern, { fpars: toText(r.fpars), result: toText(r.result) }])));
      setLoadError('');
    } catch {
      if (!signal?.aborted) setLoadError('Unable to load Pattern Master.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const changed = (row: PatternScore) => {
    const edit = edits[row.sub_pattern];
    return Boolean(edit) && (edit.fpars !== toText(row.fpars) || edit.result !== toText(row.result));
  };

  const setField = (sub: string, key: keyof Edit, value: string) =>
    setEdits((prev) => ({ ...prev, [sub]: { ...prev[sub], [key]: value.replace(/\D/g, '').slice(0, 3) } }));

  const save = async (row: PatternScore) => {
    const edit = edits[row.sub_pattern];
    setSaving(row.sub_pattern);
    try {
      const updated = await updatePatternScore(row.sub_pattern, { fpars: toValue(edit.fpars), result: toValue(edit.result) });
      setRows((prev) => prev.map((r) => (r.sub_pattern === updated.sub_pattern ? updated : r)));
      showSuccess(`${updated.sub_pattern} saved.`);
    } catch (err) {
      showError(apiErrorDetail(err, `Could not save ${row.sub_pattern}.`));
    } finally {
      setSaving(null);
    }
  };

  return (
    <section className="page-section trainees-page">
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
            Pattern Master
          </h1>
        </div>
        <div className="page-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
        <div className="dash-card reviews-table-skeleton" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="reviews-row-skeleton" />
          ))}
        </div>
      ) : loadError ? (
        <div className="dash-card" style={{ padding: spacing[2] }}>
          <EmptyState title="Could not load Pattern Master" description={loadError} />
        </div>
      ) : (
        <div className="dash-card trainees-table-panel" style={{ padding: 0, minWidth: 0, overflowX: 'auto' }}>
          <table className="mis-data-table trainees-data-table">
            <thead>
              <tr>
                <th>Main Pattern</th>
                <th>Sub Pattern</th>
                <th className="col-center">FPARS</th>
                <th className="col-center">Result</th>
                {canEdit ? <th className="col-center">Action</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const edit = edits[row.sub_pattern] ?? { fpars: '', result: '' };
                return (
                  <tr key={row.sub_pattern}>
                    <td data-label="Main Pattern">{row.main_pattern}</td>
                    <td data-label="Sub Pattern">{row.sub_pattern}</td>
                    {canEdit ? (
                      <>
                        <td data-label="FPARS" className="col-center">
                          <input
                            className="form-input"
                            style={{ width: 80, textAlign: 'center' }}
                            inputMode="numeric"
                            aria-label={`FPARS for ${row.sub_pattern}`}
                            placeholder="-"
                            value={edit.fpars}
                            onChange={(e) => setField(row.sub_pattern, 'fpars', e.target.value)}
                          />
                        </td>
                        <td data-label="Result" className="col-center">
                          <input
                            className="form-input"
                            style={{ width: 80, textAlign: 'center' }}
                            inputMode="numeric"
                            aria-label={`Result for ${row.sub_pattern}`}
                            placeholder="-"
                            value={edit.result}
                            onChange={(e) => setField(row.sub_pattern, 'result', e.target.value)}
                          />
                        </td>
                        <td data-label="Action" className="col-center">
                          <button
                            type="button"
                            className="scans-action-btn"
                            disabled={!changed(row) || saving !== null}
                            onClick={() => void save(row)}
                          >
                            {saving === row.sub_pattern ? 'Saving…' : 'Save'}
                          </button>
                        </td>
                      </>
                    ) : (
                      <>
                        <td data-label="FPARS" className="col-center">{row.fpars ?? '-'}</td>
                        <td data-label="Result" className="col-center">{row.result ?? '-'}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
