import { useEffect, useMemo, useState } from 'react';
import { triggerBlobDownload } from '../Reports/downloadReportPdf';
import { buildFingerViewIndex, findFingerViewImage } from './scanImages';
import type { ScanImage } from './scanTypes';

const HANDS = [
  { label: 'Left Hand', fingers: ['L1', 'L2', 'L3', 'L4', 'L5'] },
  { label: 'Right Hand', fingers: ['R1', 'R2', 'R3', 'R4', 'R5'] },
] as const;

const CELL = 300;
const GAP = 24;
const LABEL_H = 36;
const HAND_TITLE_H = 44;
const HEADER_H = 56;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

/** One PNG: header, then a row of five prints per hand, each finger name below its print. */
async function renderSheetPng(
  heading: string,
  printFor: (finger: string) => ScanImage | undefined,
): Promise<Blob> {
  const width = GAP + 5 * (CELL + GAP);
  const rowH = HAND_TITLE_H + CELL + LABEL_H + GAP;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = HEADER_H + HANDS.length * rowH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#111';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(heading, GAP, HEADER_H / 2 + 4);

  for (const [row, hand] of HANDS.entries()) {
    const top = HEADER_H + row * rowH;
    ctx.textAlign = 'left';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(hand.label, GAP, top + HAND_TITLE_H / 2);
    for (const [col, finger] of hand.fingers.entries()) {
      const x = GAP + col * (CELL + GAP);
      const y = top + HAND_TITLE_H;
      ctx.strokeStyle = '#ccc';
      ctx.strokeRect(x, y, CELL, CELL);
      const print = printFor(finger);
      if (print) {
        const img = await loadImage(print.url);
        const scale = Math.min(CELL / img.width, CELL / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, x + (CELL - w) / 2, y + (CELL - h) / 2, w, h);
      } else {
        ctx.textAlign = 'center';
        ctx.font = '18px sans-serif';
        ctx.fillStyle = '#999';
        ctx.fillText('No image', x + CELL / 2, y + CELL / 2);
        ctx.fillStyle = '#111';
      }
      ctx.textAlign = 'center';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(finger, x + CELL / 2, y + CELL + LABEL_H / 2);
    }
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed'))), 'image/png'),
  );
}

type FingerprintSheetModalProps = {
  open: boolean;
  scanId: string;
  name: string;
  images: ScanImage[];
  loading?: boolean;
  onClose: () => void;
  /** Called after the sheet is saved (Upload: this unlocks Export). */
  onDownloaded?: () => void;
};

/** All ten centre-view prints on one sheet, grouped by hand. */
export function FingerprintSheetModal({ open, scanId, name, images, loading, onClose, onDownloaded }: FingerprintSheetModalProps) {
  const index = useMemo(() => buildFingerViewIndex(images), [images]);
  const centrePrints = useMemo(
    () =>
      HANDS.flatMap((hand) => hand.fingers).flatMap((finger) => {
        const image = findFingerViewImage(images, finger, 'C', index);
        return image ? [{ finger, image }] : [];
      }),
    [images, index],
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const downloadCentrePrints = async () => {
    setSaving(true);
    setSaveError('');
    try {
      const byFinger = new Map<string, ScanImage>(centrePrints.map(({ finger, image }) => [finger, image]));
      const heading = name ? `Scan ID: ${scanId} · Name: ${name}` : `Scan ID: ${scanId}`;
      triggerBlobDownload(await renderSheetPng(heading, (finger) => byFinger.get(finger)), `${scanId}.png`);
      onDownloaded?.();
    } catch {
      setSaveError('Could not download the images. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-panel fingerprint-sheet-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fingerprint-sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="fingerprint-sheet-title" className="modal-title">
              Scan images
            </h2>
            <p className="modal-subtitle">
              Scan ID: {scanId} · Name: {name}
            </p>
            {saveError ? <p className="modal-subtitle" role="alert">{saveError}</p> : null}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn-pill-secondary"
              disabled={loading || saving || centrePrints.length === 0}
              title="Save all centre prints as one picture"
              onClick={downloadCentrePrints}
            >
              {saving ? 'Saving…' : 'Download'}
            </button>
            <button type="button" className="btn-icon" aria-label="Close" onClick={onClose}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="modal-body fingerprint-sheet-body">
          {HANDS.map((hand) => (
            <section key={hand.label} className="fingerprint-sheet-hand">
              <h3 className="fingerprint-sheet-hand-title">{hand.label}</h3>
              <div className="fingerprint-sheet-row">
                {hand.fingers.map((finger) => {
                  const image = loading ? undefined : findFingerViewImage(images, finger, 'C', index);
                  return (
                    <figure key={finger} className="fingerprint-sheet-cell">
                      {image ? (
                        <img src={image.url} alt={`${finger} fingerprint`} loading="lazy" />
                      ) : (
                        <span className={`fingerprint-sheet-empty${loading ? ' is-loading' : ''}`}>
                          {loading ? '' : 'No image'}
                        </span>
                      )}
                      <figcaption>{finger}</figcaption>
                    </figure>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
