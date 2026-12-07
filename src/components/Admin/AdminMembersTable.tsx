import type { AdminMemberApi } from '../../api/types';
import { colors } from '../../styles/theme';
import { TrashButton } from '../common/TrashButton';
import { useCurrentMember } from '../Auth/MemberContext';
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
};

export function AdminMembersTable({
  rows,
  totalCount,
  rowOffset = 0,
  onEdit,
  onDelete,
}: AdminMembersTableProps) {
  const canEdit = isSuperAdminRole(useCurrentMember()?.role);
  return (
    <div className="dash-card scans-table-card" style={{ width: '100%' }}>
      <div className="scans-card-head">
        <div>
          <h2 className="scans-card-title">All accounts</h2>
          <p className="scans-card-sub">
            {canEdit
              ? 'Edit admin fields · enable or disable sign-in from the edit modal'
              : 'View every associate · only Super Admin can edit'}
          </p>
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
              <th>Billing</th>
              <th>Created</th>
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
                  </td>
                  <td data-label="Email">{member.email}</td>
                  <td data-label="Role">{member.role}</td>
                  <td data-label="Type">{member.mla_type || '-'}</td>
                  <td data-label="Subscription">{member.mas_type || '-'}</td>
                  <td data-label="Mentor">{member.mentored_by || '-'}</td>
                  <td data-label="Billing">{member.billing || '-'}</td>
                  <td data-label="Created">{member.created_at}</td>
                  <td data-label="Status">
                    <span className="scans-status-chip" style={statusStyles(member.status)}>
                      {member.status}
                    </span>
                  </td>
                  <td data-label="Admin">
                    <button type="button" className="scans-action-btn" onClick={() => onEdit(member)}>
                      {canEdit ? 'Edit' : 'View'}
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
            <p className="reports-empty-title">No accounts yet</p>
            <p className="reports-empty-sub">Create the first member account above.</p>
          </div>
        )}
      </div>
    </div>
  );
}
