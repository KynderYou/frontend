import { useCallback, useEffect, useState } from 'react';
import {
  ApiError,
  approveRegistration,
  declineRegistration,
  getAdminMentors,
  getRegistrations,
  registrationReportPath,
} from '../../api';
import type { Registration } from '../../api';
import type { AdminMentorApi } from '../../api/types';
import { ConfirmModal } from '../common/ConfirmModal';
import { ProtectedFileButton } from '../common/ProtectedFileButton';
import { EmptyState } from '../common/EmptyState';
import { FormSelect } from '../common/FormSelect';
import { PageHeader } from '../common/PageHeader';
import { useToast } from '../common/ToastProvider';
import type { AppView } from '../Layout/navItems';

type RegistrationsPageProps = {
  onOpenMobileMenu?: () => void;
  onOpenProfile?: () => void;
  onNavigate?: (view: AppView, target?: string) => void;
};

// MiDNA 2.0 chart: the role sets the subscription.
const ROLES: { role: string; tier: string }[] = [
  { role: 'Trainee', tier: 'trainee list, no login' },
  { role: 'Counsellor', tier: 'Copper' },
  { role: 'Consultant', tier: 'Silver' },
  { role: 'Smart Life Coach', tier: 'Gold' },
  { role: 'Expert', tier: 'Diamond' },
  { role: 'Trainer', tier: 'Platinum' },
  { role: 'Mentor', tier: 'Radium' },
  { role: 'Admin', tier: 'Radium' },
];
const NEEDS_MENTOR = new Set(['Trainee', 'Counsellor', 'Consultant', 'Smart Life Coach', 'Expert']);

type Approval = { role: string; mentorId: string; uid: string };
const EMPTY_APPROVAL: Approval = { role: '', mentorId: '', uid: '' };

function apiMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const body = err.body as { detail?: unknown } | null;
    if (body && typeof body.detail === 'string') return body.detail;
  }
  return fallback;
}

/** Super Admin: approve or decline self-registrations; the role picks the subscription. */
export function RegistrationsPage({ onOpenMobileMenu, onOpenProfile, onNavigate }: RegistrationsPageProps) {
  const { showSuccess, showError } = useToast();
  const [rows, setRows] = useState<Registration[]>([]);
  const [mentors, setMentors] = useState<AdminMentorApi[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<number | null>(null);
  const [approval, setApproval] = useState<Approval>(EMPTY_APPROVAL);
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState<Registration | null>(null);
  const approving = rows.find((r) => r.id === openId) ?? null;

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const [regs, mentorRows] = await Promise.all([getRegistrations(signal), getAdminMentors(signal, true)]);
      setRows(regs);
      setMentors(mentorRows.mentors);
    } catch (err) {
      if (!signal?.aborted) showError(apiMessage(err, 'Unable to load registrations.'));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const openApproval = (row: Registration) => {
    setOpenId(row.id);
    setApproval(EMPTY_APPROVAL);
  };

  const approve = async (row: Registration) => {
    if (!approval.role) return showError('Choose the role.');
    if (NEEDS_MENTOR.has(approval.role) && !approval.mentorId) return showError('Choose the trainer or mentor.');
    setBusy(true);
    try {
      setRows(
        await approveRegistration(row.id, {
          role: approval.role,
          mentored_by_id: approval.mentorId ? Number(approval.mentorId) : null,
          uid: approval.uid.trim() || null,
        }),
      );
      setOpenId(null);
      showSuccess(
        approval.role === 'Trainee'
          ? `${row.name} added to the trainee list.`
          : `${row.name} approved · they sign in with ${row.login_email} and password123.`,
      );
    } catch (err) {
      showError(apiMessage(err, 'Could not approve.'));
    } finally {
      setBusy(false);
    }
  };

  const decline = async (row: Registration) => {
    setBusy(true);
    try {
      setRows(await declineRegistration(row.id));
      setDeclining(null);
      showSuccess(`${row.name} declined.`);
    } catch (err) {
      showError(apiMessage(err, 'Could not decline.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="page-section">
      <PageHeader
        title="New Registrations"
        onOpenMobileMenu={onOpenMobileMenu}
        onOpenProfile={onOpenProfile}
        onNavigate={onNavigate}
      />
      <div className="dash-card scans-table-card" style={{ width: '100%' }}>
        {loading ? null : rows.length === 0 ? (
          <EmptyState title="No new registrations" />
        ) : (
          <div className="scans-table-wrap">
            <table className="scans-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email (login)</th>
                  <th>Qualification</th>
                  <th>Psychologist</th>
                  <th>GBP Report</th>
                  <th>DOB</th>
                  <th>Address</th>
                  <th>Registered</th>
                  <th className="col-center">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td data-label="Name">
                      <span className="scans-table-file-static">{row.name}</span>
                      <span className="scans-table-meta">{row.mobile}</span>
                    </td>
                    <td data-label="Email (login)">{row.login_email}</td>
                    <td data-label="Qualification" style={{ maxWidth: 200, whiteSpace: 'normal' }}>{row.qualification || '-'}</td>
                    <td data-label="Psychologist">{row.is_psychologist == null ? '-' : row.is_psychologist ? 'Yes' : 'No'}</td>
                    <td data-label="GBP Report">
                      {row.report_id ? <ProtectedFileButton path={registrationReportPath(row.report_id)} /> : '-'}
                    </td>
                    <td data-label="DOB">{row.dob ?? '-'}</td>
                    <td data-label="Address" style={{ maxWidth: 260, whiteSpace: 'normal' }}>{row.address || '-'}</td>
                    <td data-label="Registered">{new Date(row.registered_at).toLocaleDateString()}</td>
                    <td data-label="Action" className="col-center">
                      <div className="table-actions">
                        <button type="button" className="scans-action-btn" disabled={busy} onClick={() => openApproval(row)}>
                          Approve
                        </button>
                        <button type="button" className="scans-action-btn is-danger" disabled={busy} onClick={() => setDeclining(row)}>
                          Decline
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        open={approving != null}
        title={approving ? `Approve ${approving.name}` : 'Approve'}
        subtitle={approving ? (approval.role === 'Trainee' ? 'Joins the trainee list · no login' : `Signs in with ${approving.login_email}`) : undefined}
        confirmLabel="Approve"
        busy={busy}
        onClose={() => setOpenId(null)}
        onConfirm={() => approving && void approve(approving)}
      >
        <div className="modal-form-grid">
          <FormSelect
            label="Role"
            required
            value={approval.role}
            onChange={(role) => setApproval((a) => ({ ...a, role }))}
            placeholder="Select role"
            options={ROLES.map((r) => ({ value: r.role, label: `${r.role} · ${r.tier}` }))}
            disabled={busy}
          />
          {NEEDS_MENTOR.has(approval.role) ? (
            <FormSelect
              label={approval.role === 'Trainee' ? 'Trainer' : 'Trainer / Mentor'}
              required
              value={approval.mentorId}
              onChange={(mentorId) => setApproval((a) => ({ ...a, mentorId }))}
              placeholder={approval.role === 'Trainee' ? 'Select trainer' : 'Select trainer or mentor'}
              options={mentors.map((m) => ({ value: String(m.id), label: m.name }))}
              disabled={busy}
            />
          ) : null}
          {approval.role && approval.role !== 'Trainee' ? (
            <label className="form-field">
              <span className="form-label">UID (from their report)</span>
              <input
                className="form-input"
                value={approval.uid}
                maxLength={64}
                placeholder="Optional · can be added later"
                onChange={(e) => setApproval((a) => ({ ...a, uid: e.target.value }))}
                disabled={busy}
              />
            </label>
          ) : null}
        </div>
      </ConfirmModal>

      <ConfirmModal
        open={declining != null}
        title="Decline registration?"
        subtitle={declining ? `${declining.name} · ${declining.login_email}` : undefined}
        confirmLabel="Decline"
        danger
        busy={busy}
        onClose={() => setDeclining(null)}
        onConfirm={() => declining && void decline(declining)}
      >
        The registration is removed and they can register again.
      </ConfirmModal>
    </section>
  );
}
