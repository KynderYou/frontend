import { colors, typography } from '../../styles/theme';
import { NotificationButton } from '../Layout/NotificationButton';
import { ProfileAvatarButton } from '../Layout/ProfileAvatarButton';
import type { AppView } from '../Layout/navItems';

const theme = colors.light;

type PageHeaderProps = {
  title: string;
  onOpenMobileMenu?: () => void;
  onOpenProfile?: () => void;
  onNavigate?: (view: AppView, target?: string) => void;
};

/** Title + menu / notifications / avatar, for the newer admin pages. */
export function PageHeader({ title, onOpenMobileMenu, onOpenProfile, onNavigate }: PageHeaderProps) {
  return (
    <div className="page-header">
      <div className="page-title-block" style={{ minWidth: 0, flex: 1 }}>
        <h1 className="page-title" style={{ margin: 0, ...typography.roles.pageTitle, color: theme['text-primary'] }}>
          {title}
        </h1>
      </div>
      <div className="page-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="btn-icon mobile-menu-btn" aria-label="Open menu" onClick={onOpenMobileMenu}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <NotificationButton onNavigate={onNavigate} />
        <ProfileAvatarButton onClick={onOpenProfile} />
      </div>
    </div>
  );
}
