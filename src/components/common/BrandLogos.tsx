import midnaLogo from '../../assets/midna-powered.png';

type BrandLogosProps = {
  /** Logo height in px. */
  height: number;
  /** Collapsed sidebar: same mark, kept for callers. */
  compact?: boolean;
  className?: string;
};

/** Midna Global logo only (KynderYou mark removed, H.O 17 Dec 2026). */
export function BrandLogos({ height, className }: BrandLogosProps) {
  return (
    <div className={`brand-logos ${className ?? ''}`} style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
      <img
        src={midnaLogo}
        alt="Midna Global"
        style={{ height, width: 'auto', objectFit: 'contain', flexShrink: 1, minWidth: 0 }}
      />
    </div>
  );
}
