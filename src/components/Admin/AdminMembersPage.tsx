import { useCallback, useEffect, useState } from 'react';
import { deleteAdminMember, getAdminMembers, getAdminMentors, getRightsTiers } from '../../api';
import type { AdminMemberApi } from '../../api/types';
import { isAdminRole } from '../../utils/roles';
import { colors, spacing, typography } from '../../styles/theme';
import { SkeletonTableCard } from '../common/Skeleton';
import { TablePager } from '../common/TablePager';
import { useClientPagination } from '../../hooks/useClientPagination';
import { NotificationButton } from '../Layout/NotificationButton';
import { ProfileAvatarButton } from '../Layout/ProfileAvatarButton';
import { useToast } from '../common/ToastProvider';
import { AdminMemberProfileModal } from './AdminMemberProfileModal';
import { AdminMembersTable } from './AdminMembersTable';
import { CreateAccountModal } from './CreateAccountModal';
import { useCurrentMember } from '../Auth/MemberContext';
import { isSuperAdminRole } from '../../utils/roles';
import { type MentorOption, type RightsTierOption } from './adminProfileForm';

const theme = colors.light;
const MEMBERS_PAGE_SIZE = 20;

type AdminMembersPageProps = {
  onOpenMobileMenu?: () => void;
  onOpenProfile?: () => void;
  onNavigate?: (view: import('../Layout/navItems').AppView, target?: string) => void;
};

export function AdminMembersPage({ onOpenMobileMenu, onOpenProfile, onNavigate }: AdminMembersPageProps) {
  const { showSuccess, showError } = useToast();
  const [members, setMembers] = useState<AdminMemberApi[]>([]);
  const [mentors, setMentors] = useState<MentorOption[]>([]);
  const [rightsTiers, setRightsTiers] = useState<RightsTierOption[]>([]);
  const [editMember, setEditMember] = useState<AdminMemberApi | null>(null);
  const [creating, setCreating] = useState(false);
  const viewerIsSuperAdmin = isSuperAdminRole(useCurrentMember()?.role);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadPage = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const [membersState, mentorsState, tiers] = await Promise.all([
        getAdminMembers(signal),
        getAdminMentors(signal),
        getRightsTiers(signal).catch(() => [] as Awaited<ReturnType<typeof getRightsTiers>>),
      ]);
      setMembers(membersState.members);
      setMentors(
        mentorsState.mentors.map((mentor) => ({
          id: String(mentor.id),
          name: mentor.name,
          role: mentor.role,
        })),
      );
      const nextTiers: RightsTierOption[] = tiers.map((t) => ({
        name: t.name,
        billing_percent: t.billing_percent,
      }));
      setRightsTiers(nextTiers);
      setLoadError('');
    } catch {
      if (!signal?.aborted) setLoadError('Unable to load member accounts.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadPage(controller.signal);
    return () => controller.abort();
  }, [loadPage]);

  const admins: MentorOption[] = members
    .filter((member) => isAdminRole(member.role))
    .map((member) => ({ id: String(member.id), name: member.name, role: member.role }));

  const membersPagination = useClientPagination(members, MEMBERS_PAGE_SIZE, members.length);

  const handleDelete = async (member: AdminMemberApi) => {
    try {
      const result = await deleteAdminMember(member.id);
      setMembers((current) => current.filter((row) => row.id !== result.id));
      showSuccess(result.message);
    } catch {
      showError(`Unable to delete ${member.name}.`);
    }
  };

  const handleProfileSaved = (member: AdminMemberApi) => {
    setMembers((current) => current.map((row) => (row.id === member.id ? member : row)));
    showSuccess(`Admin profile updated for ${member.name}.`);
  };

  if (loading) {
    return (
      <section className="page-section">
        <div className="page-header">
          <div className="page-title-block" style={{ minWidth: 0, flex: 1 }}>
            <h1 className="page-title" style={{ margin: 0, color: theme['text-primary'] }}>Associate Master</h1>
          </div>
        </div>
        <div className="admin-members-layout" style={{ display: 'grid', gap: spacing[5] }}>
          <SkeletonTableCard rows={10} columns={6} />
        </div>
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="page-section">
        <div className="dash-card" style={{ padding: spacing[5] }}>
          <p style={{ margin: 0, color: theme.error }}>{loadError}</p>
          <button type="button" className="btn-pill-secondary" style={{ marginTop: spacing[3] }} onClick={() => loadPage()}>
            Retry
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="page-section">
      <AdminMemberProfileModal
        open={editMember != null}
        member={editMember}
        mentors={mentors}
        admins={admins}
        rightsTiers={rightsTiers}
        onClose={() => setEditMember(null)}
        onSaved={handleProfileSaved}
      />
      <CreateAccountModal
        open={creating}
        mentors={mentors}
        onClose={() => setCreating(false)}
        onCreated={(member, message) => {
          setMembers((current) => [member, ...current]);
          showSuccess(message);
        }}
      />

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
            Associate Master
          </h1>
        </div>

        <div className="page-header-actions">
          <button type="button" className="btn-icon mobile-menu-btn" aria-label="Open menu" onClick={onOpenMobileMenu}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          {viewerIsSuperAdmin ? (
            <button type="button" className="btn-pill-primary" onClick={() => setCreating(true)} style={{ height: 44, padding: '0 20px' }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M12 5v14" />
                <path d="M5 12h14" />
              </svg>
              Create account
            </button>
          ) : null}
          <NotificationButton onNavigate={onNavigate} />
          <ProfileAvatarButton onClick={onOpenProfile} />
        </div>
      </div>

      <AdminMembersTable
        rows={membersPagination.pageItems}
        totalCount={membersPagination.total}
        rowOffset={(membersPagination.page - 1) * membersPagination.pageSize}
        onEdit={setEditMember}
        onDelete={handleDelete}
      />
      <TablePager
        page={membersPagination.page}
        pageSize={membersPagination.pageSize}
        total={membersPagination.total}
        onPageChange={membersPagination.setPage}
      />
    </section>
  );
}
