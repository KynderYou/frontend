import { fetchAuthenticatedAsset } from '../../api/assetUrl';

type ProtectedFileButtonProps = {
  path: string;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
};

/** Opens a file that needs the sign-in token in a new tab (the tab opens first so popup blockers allow it). */
export function ProtectedFileButton({ path, label = 'GBP Report', className = 'scans-action-btn', style }: ProtectedFileButtonProps) {
  const open = async () => {
    const tab = window.open('', '_blank');
    try {
      const url = await fetchAuthenticatedAsset(path);
      if (tab) tab.location.href = url;
      else window.open(url, '_blank');
    } catch {
      tab?.close();
      window.alert('Could not open the file.');
    }
  };
  return (
    <button
      type="button"
      className={className}
      style={style}
      onClick={(e) => {
        e.stopPropagation(); // inside clickable rows / profile tiles
        void open();
      }}
    >
      {label}
    </button>
  );
}
