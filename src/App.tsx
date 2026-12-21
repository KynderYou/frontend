import { useCallback, useEffect, useState } from 'react';
import './App.css';
import { getMe, logout as apiLogout } from './api';
import { announceAuthChange, onAuthChangeElsewhere, onSessionEnded } from './api/authEvents';
import type { Member } from './api';
import { getThemeCssVars } from './styles/theme';
import { Sidebar } from './components/Layout/Sidebar';
import { MobileNavDrawer } from './components/Layout/MobileNavDrawer';
import {
  canAccessView,
  canProcessScans,
  canUploadScans,
  defaultViewFor,
  resolveView,
  type AppView,
} from './components/Layout/navItems';
import { primarySoftGate, viewForGate } from './utils/loginGates';
import { HomeDashboard } from './components/Home/HomeDashboard';
import { ProfilePage } from './components/Profile/ProfilePage';
import { LedgerPage } from './components/Ledger/LedgerPage';
import { WalletPage } from './components/Ledger/WalletPage';
import { ScansHoPage } from './components/Scans/ScansHoPage';
import { ReportsPage } from './components/Reports/ReportsPage';
import { AuthPage } from './components/Auth/AuthPage';
import { MemberProvider } from './components/Auth/MemberContext';
import { VerifyEmailPage } from './components/Auth/VerifyEmailPage';
import { ForcePasswordChange } from './components/Auth/ForcePasswordChange';
import { AdminMembersPage } from './components/Admin/AdminMembersPage';
import { AdminTopUpsPage } from './components/Admin/AdminTopUpsPage';
import { ReviewRewardsPage } from './components/Admin/ReviewRewardsPage';
import { RightsMasterPage } from './components/Admin/RightsMasterPage';
import { StatusMasterPage } from './components/Admin/StatusMasterPage';
import { PatternMasterPage } from './components/Admin/PatternMasterPage';
import { RegistrationsPage } from './components/Admin/RegistrationsPage';
import { TraineeListPage } from './components/Admin/TraineeListPage';
import { NetworkPage } from './components/Network/NetworkPage';
import { MentorTraineesPage } from './components/Trainees/MentorTraineesPage';
import { MentorMlasPage } from './components/Mlas/MentorMlasPage';
import { CommunicationsPage } from './components/Communications/CommunicationsPage';
import { MisScansPage } from './components/Mis/MisScansPage';
import { NetworkPerformancePage } from './components/Mis/NetworkPerformancePage';
import { MisCabPage } from './components/Mis/MisCabPage';
import { ReviewsPage } from './components/Reviews/ReviewsPage';
import { ToastProvider } from './components/common/ToastProvider';
import { NotificationsPage } from './components/Notifications/NotificationsPage';
import { NotificationProvider } from './components/Notifications/NotificationContext';
import { isAdminRole } from './utils/roles';

/** Covers iPhone 14 Pro Max (430px) and similar phones / small tablets */
const MOBILE_QUERY = '(max-width: 860px)';

/** Views whose panels manage their own scrolling and should fill the viewport height */
const fillViews = new Set<AppView>(['network', 'mis-scans', 'mis-cab', 'admin-topups', 'mis-reviews']);

const DEFAULT_VIEW: AppView = 'dashboard';

type HashState = {
  view: AppView;
  threadId: string | null;
  topUpId: number | null;
  misScanCode: string | null;
  verifyToken: string | null;
  isVerifyEmailRoute: boolean;
};

/** The URL hash is the source of truth for the current page, so refresh keeps you here.
 *  Thread deep-links look like `#/mis-communications?thread=c1`. */
function parseHash(): HashState {
  if (typeof window === 'undefined') {
    return { view: DEFAULT_VIEW, threadId: null, topUpId: null, misScanCode: null, verifyToken: null, isVerifyEmailRoute: false };
  }
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  const params = new URLSearchParams(queryPart);
  const verifyToken = params.get('token');
  if (pathPart === 'verify-email') {
    return {
      view: DEFAULT_VIEW,
      threadId: null,
      topUpId: null,
      misScanCode: null,
      verifyToken,
      isVerifyEmailRoute: true,
    };
  }
  const view = resolveView(pathPart) ?? DEFAULT_VIEW;
  const threadId = params.get('thread');
  const topUpRaw = params.get('id');
  const topUpId = topUpRaw && /^\d+$/.test(topUpRaw) ? Number(topUpRaw) : null;
  const misScanCode = params.get('scan');
  return { view, threadId, topUpId, misScanCode, verifyToken: null, isVerifyEmailRoute: false };
}

function writeHash(
  view: AppView,
  options: { threadId?: string | null; topUpId?: number | null; misScanCode?: string | null } = {},
) {
  const params = new URLSearchParams();
  if (view === 'mis-communications' && options.threadId) {
    params.set('thread', options.threadId);
  }
  if (view === 'admin-topups' && options.topUpId) {
    params.set('id', String(options.topUpId));
  }
  if (view === 'mis-scans' && options.misScanCode) {
    params.set('scan', options.misScanCode);
  }
  if ((view === 'mis-cab' || view === 'reports' || view === 'scans') && options.misScanCode) {
    params.set('scan', options.misScanCode);
  }
  const query = params.toString();
  window.location.hash = query ? `#/${view}?${query}` : `#/${view}`;
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  // The session cookie is HttpOnly, so only the API can say whether we're signed in.
  const [authChecking, setAuthChecking] = useState(true);
  const [signedOutMessage, setSignedOutMessage] = useState('');
  const [member, setMember] = useState<Member | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  // Signed in with unread notices: Communications opens on the Inbox.
  const [openInbox, setOpenInbox] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [view, setView] = useState<AppView>(() => parseHash().view);
  const [threadId, setThreadId] = useState<string | null>(() => parseHash().threadId);
  const [topUpId, setTopUpId] = useState<number | null>(() => parseHash().topUpId);
  const [misScanCode, setMisScanCode] = useState<string | null>(() => parseHash().misScanCode);
  const [verifyToken, setVerifyToken] = useState<string | null>(() => parseHash().verifyToken);
  const [isVerifyEmailRoute, setIsVerifyEmailRoute] = useState(() => parseHash().isVerifyEmailRoute);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(MOBILE_QUERY).matches : false
  );

  useEffect(() => {
    const vars = getThemeCssVars('light');
    Object.entries(vars).forEach(([key, value]) => {
      document.documentElement.style.setProperty(key, value);
    });
  }, []);

  useEffect(() => {
    const current = parseHash();
    if (
      current.view !== view ||
      current.threadId !== threadId ||
      current.topUpId !== topUpId ||
      current.misScanCode !== misScanCode
    ) {
      if (!isVerifyEmailRoute) {
        writeHash(view, { threadId, topUpId, misScanCode });
      }
    }
  }, [view, threadId, topUpId, misScanCode, isVerifyEmailRoute]);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseHash();
      setView(next.view);
      setThreadId(next.threadId);
      setTopUpId(next.topUpId);
      setMisScanCode(next.misScanCode);
      setVerifyToken(next.verifyToken);
      setIsVerifyEmailRoute(next.isVerifyEmailRoute);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = (requestedView: AppView, target?: string) => {
    const nextView = resolveView(requestedView) ?? DEFAULT_VIEW;
    setView(nextView);
    if (nextView === 'mis-communications' && target) {
      setThreadId(target);
      setTopUpId(null);
      setMisScanCode(null);
      return;
    }
    if (nextView === 'admin-topups' && target && /^\d+$/.test(target)) {
      setTopUpId(Number(target));
      setThreadId(null);
      setMisScanCode(null);
      return;
    }
    if (nextView === 'mis-scans' && target) {
      setMisScanCode(target);
      setThreadId(null);
      setTopUpId(null);
      return;
    }
    if ((nextView === 'mis-cab' || nextView === 'reports' || nextView === 'scans') && target) {
      setMisScanCode(target);
      setThreadId(null);
      setTopUpId(null);
      return;
    }
    setThreadId(null);
    setTopUpId(null);
    setMisScanCode(null);
  };

  const clearMisScanCode = useCallback(() => setMisScanCode(null), []);

  // The session cookie is shared by every tab: if another tab signs in as someone else (or out), reload so
  // this tab never shows one member's name over another member's data.
  useEffect(() => onAuthChangeElsewhere(() => window.location.reload()), []);

  // Any API call that finds the session ended (signed in elsewhere, expired) sends us to sign-in with the reason.
  useEffect(
    () =>
      onSessionEnded((message) => {
        setMember(null);
        setIsAuthenticated(false);
        setSignedOutMessage(message);
      }),
    [],
  );

  const openCommunicationThread = (id: string) => {
    setThreadId(id);
    setView('mis-communications');
  };

  useEffect(() => {
    let cancelled = false;
    getMe()
      .then((current) => {
        if (cancelled) return;
        setMember(current);
        // Soft gates (unread notices, dues) redirect once at sign-in, not on every refresh.
        setIsAuthenticated(true);
      })
      .catch(() => {
        if (cancelled) return;
        setMember(null);
        setIsAuthenticated(false);
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!member) return;
    if (!canAccessView(view, member.nav)) {
      setView(defaultViewFor(member.nav));
      setThreadId(null);
      setTopUpId(null);
      setMisScanCode(null);
    }
  }, [member, view]);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const onChange = () => {
      const mobile = media.matches;
      setIsMobile(mobile);
      if (!mobile) setMobileMenuOpen(false);
    };
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileMenuOpen]);

  const handleLogout = () => {
    void apiLogout()
      .catch(() => undefined)
      .finally(announceAuthChange);
    setSignedOutMessage('');
    setMember(null);
    setThreadId(null);
    setTopUpId(null);
    setMisScanCode(null);
    setView(DEFAULT_VIEW);
    setMobileMenuOpen(false);
    setIsAuthenticated(false);
  };

  if (authChecking) {
    return null;
  }

  // Default password (approved registration): nothing else until they choose their own. The API enforces this too.
  if (isAuthenticated && member?.must_change_password) {
    return (
      <ForcePasswordChange
        name={member.name}
        onLogout={handleLogout}
        onDone={() => {
          void getMe().then((current) => setMember(current));
        }}
      />
    );
  }

  return (
    <ToastProvider>
      <MemberProvider member={member} setMember={setMember} logout={handleLogout}>
      {!isAuthenticated ? (
        isVerifyEmailRoute ? (
          <VerifyEmailPage
            token={verifyToken}
            onGoToSignIn={() => {
              setIsVerifyEmailRoute(false);
              setVerifyToken(null);
              window.location.hash = '#/dashboard';
            }}
          />
        ) : (
          <AuthPage
            signedOutMessage={signedOutMessage}
            onAuthenticated={(current, gates) => {
              announceAuthChange();
              setSignedOutMessage('');
              setMember(current);
              setIsAuthenticated(true);
              const gateView = viewForGate(primarySoftGate(gates));
              if (gateView) {
                setOpenInbox(gateView === 'mis-communications');
                navigate(gateView);
              }
            }}
          />
        )
      ) : (
        <div className={`app-frame ${isMobile ? 'is-mobile' : ''}`}>
      <NotificationProvider onNavigate={navigate}>
      <div className="app-shell">
        {!isMobile && member && (
          <Sidebar
            collapsed={collapsed}
            onToggle={() => setCollapsed((v) => !v)}
            activeView={view}
            onNavigate={navigate}
            onLogout={handleLogout}
            nav={member.nav}
          />
        )}
        <div className={`app-main${fillViews.has(view) ? ' app-main--fill' : ''}`}>
          <main className={`app-content panel${fillViews.has(view) ? ' app-content--fill' : ''}`}>
            {view === 'profile' ? (
              <ProfilePage
                onBack={() => navigate('dashboard')}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
              />
            ) : view === 'notifications' ? (
              <NotificationsPage
                onBack={() => navigate('dashboard')}
                onNavigate={navigate}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
              />
            ) : view === 'dashboard' ? (
              <HomeDashboard
                nav={member?.nav}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
                onNavigate={navigate}
                onReply={openCommunicationThread}
              />
            ) : view === 'ledger' ? (
              <LedgerPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
              />
            ) : view === 'wallet' ? (
              <WalletPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
              />
            ) : view === 'scans' ? (
              <ScansHoPage
                isAdmin={isAdminRole(member?.role)}
                canUpload={member ? canUploadScans(member.nav) : false}
                canProcess={member ? canProcessScans(member.nav) : false}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
                onOpenLedger={() => navigate('ledger')}
                openScanCode={misScanCode}
                onScanOpened={clearMisScanCode}
              />
            ) : view === 'reports' ? (
              <ReportsPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
                onOpenLedger={() => navigate('ledger')}
                openCabForScan={misScanCode}
                onCabOpened={() => setMisScanCode(null)}
              />
            ) : view === 'admin-members' ? (
              <AdminMembersPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
                onNavigate={navigate}
              />
            ) : view === 'admin-topups' ? (
              <AdminTopUpsPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
                initialRequestId={topUpId}
                onNavigate={navigate}
              />
            ) : view === 'admin-registrations' ? (
              <RegistrationsPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
                onNavigate={navigate}
              />
            ) : view === 'admin-referral-tags' ? (
              <TraineeListPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
                onNavigate={navigate}
              />
            ) : view === 'admin-review-rewards' ? (
              <ReviewRewardsPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
              />
            ) : view === 'admin-rights-master' ? (
              <RightsMasterPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
              />
            ) : view === 'admin-status-master' ? (
              <StatusMasterPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
              />
            ) : view === 'admin-pattern-master' ? (
              <PatternMasterPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
              />
            ) : view === 'network' ? (
              <NetworkPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
              />
            ) : view === 'mentor-trainees' ? (
              <MentorTraineesPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
              />
            ) : view === 'mentor-trainee-list' ? (
              <TraineeListPage
                readOnly
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
                onNavigate={navigate}
              />
            ) : view === 'mentor-mlas' ? (
              <MentorMlasPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
              />
            ) : view === 'mis-communications' ? (
              <CommunicationsPage
                memberRole={member?.role}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
                initialThreadId={threadId}
                openInbox={openInbox}
                onThreadSelect={setThreadId}
              />
            ) : view === 'mis-scans' ? (
              <MisScansPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
                initialScanCode={misScanCode}
                onNavigate={navigate}
              />
            ) : view === 'mis-network' ? (
              <NetworkPerformancePage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
              />
            ) : view === 'mis-reviews' ? (
              <ReviewsPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
              />
            ) : view === 'mis-cab' ? (
              <MisCabPage
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenProfile={() => navigate('profile')}
                initialScanCode={misScanCode}
                onClearInitialScan={() => setMisScanCode(null)}
              />
            ) : null}
          </main>
        </div>
      </div>

      {isMobile && member && (
        <MobileNavDrawer
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          activeView={view}
          onNavigate={navigate}
          onLogout={handleLogout}
          nav={member.nav}
        />
      )}
      </NotificationProvider>
    </div>
      )}
      </MemberProvider>
    </ToastProvider>
  );
}

export default App;
