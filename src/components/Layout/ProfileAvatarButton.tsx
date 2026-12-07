import { useEffect, useState } from 'react';
import { fetchAuthenticatedAsset } from '../../api';
import { shadow } from '../../styles/theme';
import { memberInitial, useCurrentMember, useMemberActions } from '../Auth/MemberContext';

type ProfileAvatarButtonProps = {
  onClick?: () => void;
  /** Override when member context is unavailable */
  name?: string;
};

/** Top-right avatar — photo when set, otherwise Midna pink initial. Click opens My Profile / Log out. */
export function ProfileAvatarButton({ onClick, name }: ProfileAvatarButtonProps) {
  const member = useCurrentMember();
  const initial = name?.trim()
    ? name.trim().charAt(0).toUpperCase()
    : memberInitial(member);
  const avatarPath = member?.avatar_url ?? null;
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const { logout } = useMemberActions();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!avatarPath) {
      setPhotoUrl(null);
      return undefined;
    }

    let cancelled = false;
    let objectUrl: string | null = null;

    fetchAuthenticatedAsset(avatarPath)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setPhotoUrl(url);
      })
      .catch(() => {
        if (!cancelled) setPhotoUrl(null);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [avatarPath]);

  const menuItemStyle = {
    display: 'block',
    width: '100%',
    padding: '8px 14px',
    border: 'none',
    background: 'none',
    textAlign: 'left' as const,
    cursor: 'pointer',
    fontSize: 14,
    whiteSpace: 'nowrap' as const,
  };

  return (
    <div
      style={{ position: 'relative', flexShrink: 0 }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setMenuOpen(false);
      }}
    >
    <button
      type="button"
      onClick={() => setMenuOpen((open) => !open)}
      aria-label="Profile menu"
      aria-haspopup="menu"
      aria-expanded={menuOpen}
      style={{
        width: 42,
        height: 42,
        borderRadius: '50%',
        border: 'none',
        padding: 0,
        flexShrink: 0,
        cursor: 'pointer',
        background: photoUrl ? 'transparent' : 'var(--color-primary, #DD127B)',
        color: '#fff',
        display: 'grid',
        placeItems: 'center',
        fontWeight: 600,
        fontSize: 15,
        letterSpacing: '-0.01em',
        boxShadow: shadow.avatarRing,
        overflow: 'hidden',
      }}
    >
      {photoUrl ? (
        <img
          src={photoUrl}
          alt=""
          width={42}
          height={42}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : (
        initial
      )}
    </button>
      {menuOpen ? (
        <div
          role="menu"
          style={{
            position: 'absolute',
            right: 0,
            top: 48,
            zIndex: 50,
            background: '#fff',
            borderRadius: 10,
            boxShadow: '0 6px 24px rgba(0,0,0,0.12)',
            padding: '6px 0',
          }}
        >
          <button
            type="button"
            role="menuitem"
            style={menuItemStyle}
            onClick={() => {
              setMenuOpen(false);
              onClick?.();
            }}
          >
            My Profile
          </button>
          {logout ? (
            <button
              type="button"
              role="menuitem"
              style={menuItemStyle}
              onClick={() => {
                setMenuOpen(false);
                logout();
              }}
            >
              Log out
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
