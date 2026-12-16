import { useCallback, useEffect, useState } from 'react';
import { ApiError, addListedTrainee, registrationReportPath, getAdminMentors, getTraineeList, removeListedTrainee, updateListedTrainee } from '../../api';
import type { ListedTrainee } from '../../api';
import type { AdminMentorApi } from '../../api/types';
import { ConfirmModal } from '../common/ConfirmModal';
import { ProtectedFileButton } from '../common/ProtectedFileButton';
import { EmptyState } from '../common/EmptyState';
import { FormSelect } from '../common/FormSelect';
import { PageHeader } from '../common/PageHeader';
import { useToast } from '../common/ToastProvider';
import type { AppView } from '../Layout/navItems';

type TraineeListPageProps = {
  onOpenMobileMenu?: () => void;
  onOpenProfile?: () => void;
  onNavigate?: (view: AppView, target?: string) => void;
  /** Trainer / Mentor view (Network): their own trainees, no editing. */
  readOnly?: boolean;
};

type Draft = { name: string; phone: string; trainerId: string; status: string };
const EMPTY: Draft = { name: '', phone: '', trainerId: '', status: 'Active' };

function apiMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const body = err.body as { detail?: unknown } | null;
    if (body && typeof body.detail === 'string') return body.detail;
  }
  return fallback;
}

/** Admin / Super Admin keep the trainee list; each trainee belongs to a Trainer who uploads their scans. */
export function TraineeListPage({ onOpenMobileMenu, onOpenProfile, onNavigate, readOnly = false }: TraineeListPageProps) {
  const { showSuccess, showError } = useToast();
  const [rows, setRows] = useState<ListedTrainee[]>([]);
  const [trainers, setTrainers] = useState<AdminMentorApi[]>([]);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const [list, mentorState] = await Promise.all([
        getTraineeList(signal),
        readOnly ? Promise.resolve({ mentors: [] }) : getAdminMentors(signal),
      ]);
      setRows(list);
      setTrainers(mentorState.mentors.filter((m) => m.role === 'Mentor'));
    } catch (err) {
      if (!signal?.aborted) showError(apiMessage(err, 'Unable to load trainees.'));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [showError, readOnly]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const run = async (action: () => Promise<ListedTrainee[]>, done: string) => {
    setBusy(true);
    try {
      setRows(await action());
      setDraft(EMPTY);
      setEditingId(null);
      showSuccess(done);
    } catch (err) {
      showError(apiMessage(err, 'Could not save.'));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!draft.name.trim()) return showError('Enter the trainee name.');
    if (!draft.trainerId) return showError('Choose the trainer.');
    const body = { name: draft.name.trim(), phone: draft.phone.trim(), trainer_id: Number(draft.trainerId), status: draft.status };
    void run(
      () => (editingId === null ? addListedTrainee(body) : updateListedTrainee(editingId, body)),
      editingId === null ? `${body.name} added.` : `${body.name} updated.`,
    );
  };

  const edit = (row: ListedTrainee) => {
    setEditingId(row.id);
    setDraft({ name: row.name, phone: row.phone, trainerId: String(row.trainer_id), status: row.status });
  };

  const [removing, setRemoving] = useState<ListedTrainee | null>(null);
  const confirmRemove = async () => {
    if (!removing) return;
    await run(() => removeListedTrainee(removing.id), `${removing.name} removed.`);
    setRemoving(null);
  };

  const set = (key: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }));

  return (
    <section className="page-section">
      <PageHeader
        title={readOnly ? 'My Trainees' : 'Trainees'}
        onOpenMobileMenu={onOpenMobileMenu}
        onOpenProfile={onOpenProfile}
        onNavigate={onNavigate}
      />
      <div className="dash-card scans-table-card" style={{ width: '100%' }}>
        {readOnly ? null : (
          <div className="form-toolbar" style={editingId !== null ? { gridTemplateColumns: 'minmax(160px, 2fr) minmax(140px, 1.4fr) minmax(160px, 1.6fr) minmax(120px, 1fr) auto' } : undefined}>
            <label className="form-field">
              <span className="form-label">Name<span className="form-required" aria-hidden="true">*</span></span>
              <input className="form-input" placeholder="Trainee name" value={draft.name} onChange={set('name')} disabled={busy} />
            </label>
            <label className="form-field">
              <span className="form-label">Mobile</span>
              <input className="form-input" type="tel" placeholder="10-digit mobile" value={draft.phone} onChange={set('phone')} disabled={busy} />
            </label>
            <FormSelect
              label="Trainer"
              required
              value={draft.trainerId}
              onChange={(v) => setDraft((d) => ({ ...d, trainerId: v }))}
              placeholder="Select trainer"
              options={trainers.map((t) => ({ value: String(t.id), label: t.name }))}
              disabled={busy}
            />
            {editingId !== null ? (
              <FormSelect
                label="Status"
                value={draft.status}
                onChange={(v) => setDraft((d) => ({ ...d, status: v }))}
                options={[{ value: 'Active', label: 'Active' }, { value: 'Inactive', label: 'Inactive' }]}
                disabled={busy}
              />
            ) : null}
            <div className="form-toolbar-actions">
              <button type="button" className="btn-pill-primary" disabled={busy} onClick={save}>
                {editingId === null ? 'Add trainee' : 'Save'}
              </button>
              {editingId !== null ? (
                <button type="button" className="btn-pill-secondary" disabled={busy} onClick={() => { setEditingId(null); setDraft(EMPTY); }}>
                  Cancel
                </button>
              ) : null}
            </div>
          </div>
        )}
        {loading ? null : rows.length === 0 ? (
          <EmptyState title="No trainees yet" />
        ) : (
          <div className="scans-table-wrap">
            <table className="scans-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Mobile</th>
                  {readOnly ? null : <th>Trainer</th>}
                  <th className="col-center">Scans</th>
                  <th>Status</th>
                  {readOnly ? null : <th className="col-center">Action</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td data-label="Name">
                      <span className="scans-table-file-static">{row.name}</span>
                      {!readOnly && row.report_id ? (
                        <ProtectedFileButton
                          path={registrationReportPath(row.report_id)}
                          label="Registration report"
                          className="scans-action-btn admin-inline-file-btn"
                        />
                      ) : null}
                    </td>
                    <td data-label="Mobile">{row.phone || '-'}</td>
                    {readOnly ? null : <td data-label="Trainer">{row.trainer || '-'}</td>}
                    <td data-label="Scans" className="col-center">{row.scans} / 10</td>
                    <td data-label="Status">
                      <span className={`scans-table-meta`} style={{ color: row.status === 'Active' ? '#2f9e44' : undefined, fontWeight: 600 }}>
                        {row.status}
                      </span>
                    </td>
                    {readOnly ? null : (
                    <td data-label="Action" className="col-center">
                      <div className="table-actions">
                        <button type="button" className="scans-action-btn" disabled={busy} onClick={() => edit(row)}>
                          Edit
                        </button>
                        <button type="button" className="scans-action-btn is-danger" disabled={busy} onClick={() => setRemoving(row)}>
                          Remove
                        </button>
                      </div>
                    </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <ConfirmModal
        open={removing != null}
        title="Remove trainee?"
        subtitle={removing ? `${removing.name} · ${removing.trainer || 'no trainer'}` : undefined}
        confirmLabel="Remove"
        danger
        busy={busy}
        onClose={() => setRemoving(null)}
        onConfirm={() => void confirmRemove()}
      >
        Their past scans lose the trainee link. To keep it, edit them and set Inactive instead.
      </ConfirmModal>
    </section>
  );
}
