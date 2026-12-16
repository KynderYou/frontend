import type { ScanImage } from './scanTypes';

/** Only the separately uploaded consent card — saved by the backend with this exact label. Zip images never count. */
export function isConsentImage(image: ScanImage): boolean {
  return image.label === 'Consent form';
}

const VIEW_SUFFIX = {
  L: 'Left',
  C: 'Center',
  R: 'Right',
} as const;

export type FingerViewTab = keyof typeof VIEW_SUFFIX;

function viewTabFromSuffix(suffix: string): FingerViewTab | null {
  const normalized = suffix.toLowerCase();
  if (normalized === 'left') return 'L';
  if (normalized === 'center') return 'C';
  if (normalized === 'right') return 'R';
  return null;
}

/** Fast lookup map: key is "L1:C", "R3:L", etc. */
export function buildFingerViewIndex(images: ScanImage[]): Map<string, ScanImage> {
  const index = new Map<string, ScanImage>();
  for (const image of images) {
    const base = image.name.replace(/\.[^.]+$/i, '');
    const match = base.match(/^([LR])(\d+)(Center|Left|Right)$/i);
    if (!match) continue;
    const finger = `${match[1].toUpperCase()}${match[2]}`;
    const view = viewTabFromSuffix(match[3]);
    if (view) {
      index.set(`${finger}:${view}`, image);
    }
  }
  return index;
}

export function findFingerViewImage(
  images: ScanImage[],
  finger: string,
  view: FingerViewTab,
  index?: Map<string, ScanImage>,
): ScanImage | undefined {
  const lookup = index ?? buildFingerViewIndex(images);
  const fromIndex = lookup.get(`${finger}:${view}`);
  if (fromIndex) return fromIndex;

  const suffix = VIEW_SUFFIX[view];
  const expected = `${finger}${suffix}`.toLowerCase();
  return images.find((image) => {
    const base = image.name.replace(/\.[^.]+$/i, '');
    return base.toLowerCase() === expected;
  });
}
