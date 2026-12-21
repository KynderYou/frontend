import { useCallback, useEffect, useMemo, useState } from 'react';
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

type MemberFilters = { q: string; role: string; tier: string; status: string; psychologist: string; admin: string };
const NO_FILTERS: MemberFilters = { q: '', role: '', tier: '', status: '', psychologist: '', admin: '' };
const NOT_ASSIGNED = '__none__';

function matches(member: AdminMemberApi, f: MemberFilters): boolean {
  const q = f.q.trim().toLowerCase();
  if (q && ![member.name, member.email, member.phone, member.uid ?? ''].some((v) => v.toLowerCase().includes(q))) return false;
  if (f.role && member.role !== f.role) return false;
  if (f.tier && (member.mas_type || '') !== f.tier) return false;
  if (f.status && member.status !== f.status) return false;
  if (f.psychologist === 'yes' && member.is_psychologist !== true) return false;
  if (f.psychologist === 'no' && member.is_psychologist !== false) return false;
  if (f.psychologist === 'unknown' && member.is_psychologist != null) return false;
  if (f.admin === NOT_ASSIGNED && member.admin_by_id != null) return false;
  if (f.admin && f.admin !== NOT_ASSIGNED && String(member.admin_by_id ?? '') !== f.admin) return false;
  return true;
}

function uniqueSorted(values: (string | undefined)[]): string[] {
  return [...new Set(values.filter((v): v is string => Boolean(v)))].sort();
}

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
  const [filters, setFilters] = useState<MemberFilters>(NO_FILTERS);

  const loadPage = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const [membersState, mentorsState, tiers] = await Promise.all([
        getAdminMembers(signal),
        getAdminMentors(signal, true),
        getRightsTiers(signal).catch(() => [] as Awaited<ReturnType<typeof getRightsTiers>>),
      ]);
      setMembers(membersState.members);
      setMentors(
        mentorsState.mentors.map((mentor) => ({
          id: String(mentor.id),
          name: mentor.name,
          role: mentor.designation || mentor.role,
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

  const filtered = useMemo(() => members.filter((m) => matches(m, filters)), [members, filters]);
  const filtering = Object.values(filters).some(Boolean);
  const membersPagination = useClientPagination(filtered, MEMBERS_PAGE_SIZE, filtered.length);
  const setFilter = (key: keyof MemberFilters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFilters((current) => ({ ...current, [key]: e.target.value }));
    membersPagination.setPage(1);
  };
  const filterSelect = (key: keyof MemberFilters, label: string, options: { value: string; label: string }[]) => (
    <div className="form-select-wrap">
      <select className="form-input form-select admin-filter-select" aria-label={label} value={filters[key]} onChange={setFilter(key)}>
        <option value="">{label}: All</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {label}: {o.label}
          </option>
        ))}
      </select>
    </div>
  );
  const asOptions = (values: string[]) => values.map((v) => ({ value: v, label: v }));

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
        introOptions={members.map((m) => ({ id: String(m.id), name: m.name, role: m.role }))}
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

      <div className="dash-card ledger-filter-bar">
        <span className="ledger-filter-status">
          {filtering ? `${filtered.length} of ${members.length} associates` : `${members.length} associates`}
        </span>
        <div className="ledger-filter-controls admin-filter-controls">
          <input
            type="search"
            className="form-input admin-filter-search"
            placeholder="Search name, email, mobile"
            aria-label="Search associates"
            value={filters.q}
            onChange={setFilter('q')}
          />
          {filterSelect('role', 'Role', asOptions(uniqueSorted(members.map((m) => m.role))))}
          {filterSelect('tier', 'Subscription', asOptions(uniqueSorted(members.map((m) => m.mas_type))))}
          {filterSelect('status', 'Status', asOptions(uniqueSorted(members.map((m) => m.status))))}
          {filterSelect('psychologist', 'Psychologist', [
            { value: 'yes', label: 'Yes' },
            { value: 'no', label: 'No' },
            { value: 'unknown', label: 'Not answered' },
          ])}
          {filterSelect('admin', 'Top-up admin', [
            { value: NOT_ASSIGNED, label: 'Not assigned' },
            ...admins.map((a) => ({ value: a.id, label: a.name })),
          ])}
          {filtering ? (
            <button
              type="button"
              className="ledger-filter-clear"
              onClick={() => {
                setFilters(NO_FILTERS);
                membersPagination.setPage(1);
              }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
              Clear
            </button>
          ) : null}
        </div>
      </div>

      <AdminMembersTable
        rows={membersPagination.pageItems}
        totalCount={membersPagination.total}
        rowOffset={(membersPagination.page - 1) * membersPagination.pageSize}
        onEdit={setEditMember}
        onDelete={handleDelete}
        emptyText={filtering ? 'No associates match these filters' : undefined}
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
