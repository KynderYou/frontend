import type { AdminMemberApi } from '../../api/types';
import { colors } from '../../styles/theme';
import { TrashButton } from '../common/TrashButton';
import { useCurrentMember } from '../Auth/MemberContext';
import { registrationReportPath } from '../../api';
import { ProtectedFileButton } from '../common/ProtectedFileButton';
import { isSuperAdminRole } from '../../utils/roles';

const theme = colors.light;


function statusStyles(status: string) {
  if (status === 'Active') return { color: theme.success, background: theme['success-bg'] };
  if (status === 'Invited') return { color: theme.warning, background: theme['warning-bg'] };
  if (status === 'Suspended') return { color: theme.warning, background: theme['warning-bg'] };
  if (status === 'Inactive') return { color: theme['text-muted'], background: theme['bg-muted'] };
  return { color: theme.error, background: theme['error-bg'] };
}

type AdminMembersTableProps = {
  rows: AdminMemberApi[];
  totalCount: number;
  rowOffset?: number;
  onEdit: (member: AdminMemberApi) => void;
  onDelete: (member: AdminMemberApi) => void;
  emptyText?: string;
};

export function AdminMembersTable({
  rows,
  totalCount,
  rowOffset = 0,
  onEdit,
  onDelete,
  emptyText = 'No accounts yet',
}: AdminMembersTableProps) {
  const viewerIsSuperAdmin = isSuperAdminRole(useCurrentMember()?.role);
  return (
    <div className="dash-card scans-table-card" style={{ width: '100%' }}>
      <div className="scans-card-head">
        <div>
          <h2 className="scans-card-title">{viewerIsSuperAdmin ? 'All Accounts' : 'Your network'}</h2>
        </div>
        <span className="scans-card-meta">{totalCount}</span>
      </div>

      <div className="scans-table-wrap">
        <table className="scans-table admin-members-table">
          <thead>
            <tr>
              <th>Sno</th>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Type</th>
              <th>Subscription</th>
              <th>Mentor</th>
              <th>Top-up admin</th>
              <th>Billing</th>
              <th>Address</th>
              <th>Created</th>
              {viewerIsSuperAdmin ? <th>Last active</th> : null}
              <th className="col-center">Status</th>
              <th className="col-center">Admin</th>
              <th className="col-center">Delete</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((member, index) => {
              return (
                <tr key={member.id}>
                  <td data-label="Sno">{rowOffset + index + 1}</td>
                  <td data-label="Name">
                    <span className="scans-table-file-static">{member.name}</span>
                    <span className="scans-table-meta">{member.phone}</span>
                    {member.registration_report_id ? (
                      <ProtectedFileButton
                        path={registrationReportPath(member.registration_report_id)}
                        label="GBP Report"
                        className="scans-action-btn admin-inline-file-btn"
                      />
                    ) : null}
                    {member.report_name ? (
                      <span className="scans-table-meta" title="Name in report">
                        Report: {member.report_name}
                      </span>
                    ) : null}
                  </td>
                  <td data-label="Email">{member.email}</td>
                  <td data-label="Role">{member.role}</td>
                  <td data-label="Type">{member.mla_type || '-'}</td>
                  <td data-label="Subscription">{member.mas_type || '-'}</td>
                  <td data-label="Mentor">{member.mentored_by || '-'}</td>
                  <td data-label="Top-up admin">
                    {member.topup_admin || <span className="scans-table-meta" style={{ marginTop: 0 }}>Not assigned</span>}
                  </td>
                  <td data-label="Billing">{member.billing || '-'}</td>
                  <td data-label="Address">
                    <span className="admin-address-cell" title={member.address || undefined}>
                      {member.address || '-'}
                    </span>
                  </td>
                  <td data-label="Created">
                    {member.created_at}
                    {member.last_modified_by ? (
                      <span className="scans-table-meta" title={member.last_modified_at || undefined}>
                        Modified by {member.last_modified_by}
                      </span>
                    ) : null}
                  </td>
                  {viewerIsSuperAdmin ? (
                    <td data-label="Last active">
                      {member.last_active_at || <span className="scans-table-meta" style={{ marginTop: 0 }}>Never signed in</span>}
                      {member.last_login_at ? (
                        <span className="scans-table-meta">Signed in {member.last_login_at}</span>
                      ) : null}
                    </td>
                  ) : null}
                  <td data-label="Status">
                    <span className="scans-status-chip" style={statusStyles(member.status)}>
                      {member.status}
                    </span>
                  </td>
                  <td data-label="Admin">
                    <button type="button" className="scans-action-btn" onClick={() => onEdit(member)}>
                      {viewerIsSuperAdmin || !isSuperAdminRole(member.role) ? 'Edit' : 'View'}
                    </button>
                  </td>
                  <td data-label="Delete">
                    <TrashButton label="Delete account" onClick={() => onDelete(member)} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {rows.length === 0 && (
          <div className="reports-empty">
            <p className="reports-empty-title">{emptyText}</p>
          </div>
        )}
      </div>
    </div>
  );
}
