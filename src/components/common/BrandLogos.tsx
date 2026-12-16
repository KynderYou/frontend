import kyLogo from '../../assets/ky-logo.png';
import midnaLogo from '../../assets/midna-powered.png';

type BrandLogosProps = {
  /** Logo height in px; the Midna "powered by" mark sits beside KynderYou at the same height. */
  height: number;
  /** Collapsed sidebar: KynderYou only. */
  compact?: boolean;
  className?: string;
};

/** KynderYou, powered by Midna Global. */
export function BrandLogos({ height, compact = false, className }: BrandLogosProps) {
  return (
    <div className={`brand-logos ${className ?? ''}`} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
      <img src={kyLogo} alt="KynderYou" style={{ height, width: 'auto', objectFit: 'contain', flexShrink: 1, minWidth: 0 }} />
      {compact ? null : (
        <img
          src={midnaLogo}
          alt="Powered by Midna Global"
          style={{ height, width: 'auto', objectFit: 'contain', flexShrink: 1, minWidth: 0 }}
        />
      )}
    </div>
  );
}
