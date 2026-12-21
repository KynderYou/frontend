import { useState, type ReactNode } from 'react';
import type { TraineeOption } from '../../api';
import type { ScanDetails } from './scanTypes';
import { useCurrentMember } from '../Auth/MemberContext';
import { formatPrice, priceOf } from '../Reports/reportPackages';
import {
  BASE_REFERRED_BY,
  REFERRED_BY_LABELS,
  REF_TRAINEE,
  genderOptions,
  isValidAge,
  MAX_AGE,
  MIN_AGE,
  normalizeClientType,
} from './scanDetails';

export function Chevron() {
  return (
    <svg className="form-select-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

type ScanDetailsFieldsProps = {
  scanId: string;
  scanIdPlaceholder?: string;
  value: ScanDetails;
  onChange: (next: ScanDetails) => void;
  /** The trainees this uploader may pick in Ref by. */
  referralOptions?: Pick<TraineeOption, 'id' | 'name'>[];
  /** H.O editing someone else's scan: the uploader's report prices and rights, not the signed-in admin's. */
  pricing?: { prices: number[]; typed: boolean; canHidePrice: boolean };
  disabled?: boolean;
  className?: string;
  /** Trainee uploads are always referred by the trainee, so the field is hidden. */
  hideReferredBy?: boolean;
  /** Upload: the Scan ID is assigned by the server, so the field is not shown. */
  hideScanId?: boolean;
  /** Extra fields placed first in the same grid (Upload: client Type / Family). */
  children?: ReactNode;
};

export function ScanDetailsFields({
  scanId,
  scanIdPlaceholder,
  value,
  onChange,
  referralOptions,
  disabled = false,
  className = 'form-grid',
  hideReferredBy = false,
  hideScanId = false,
  pricing,
  children,
}: ScanDetailsFieldsProps) {
  const baseOptions = BASE_REFERRED_BY as readonly string[];
  const otherCurrent = value.referredBy && !baseOptions.includes(value.referredBy) ? value.referredBy : null;
  const pickTrainee = value.referredBy === REF_TRAINEE;
  const people = referralOptions ?? [];
  const ageInvalid = value.age.trim().length > 0 && !isValidAge(value.age);
  const member = useCurrentMember();
  const prices = pricing?.prices ?? member?.report_prices ?? [];
  const typedPrice = pricing ? pricing.typed : Boolean(member?.report_price_typed);
  const canHidePrice = pricing ? pricing.canHidePrice : Boolean(member?.can_hide_price);
  // Typed prices are checked once the member leaves the field, not on every keystroke.
  const [priceTouched, setPriceTouched] = useState(false);
  const currentPrice = priceOf(value.mrp);
  const priceInvalid = typedPrice && priceTouched && Boolean(value.mrp.trim()) && !prices.includes(currentPrice);
  const keepCurrent = !typedPrice && value.mrp && !prices.includes(currentPrice) ? value.mrp : null;

  const update = (key: keyof ScanDetails) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const next = e.target.value;
    if (key === 'clientType') {
      onChange({ ...value, clientType: normalizeClientType(next) });
      return;
    }
    if (key === 'age') {
      onChange({ ...value, age: next.replace(/\D/g, '').slice(0, 3) });
      return;
    }
    onChange({ ...value, [key]: next });
  };

  return (
    <div className={className}>
      {children}
      {hideScanId ? null : (
        <label className="form-field">
          <span className="form-label">Scan Id</span>
          <input className="form-input" type="text" value={scanId} placeholder={scanIdPlaceholder} readOnly disabled />
        </label>
      )}

      <label className="form-field">
        <span className="form-label">Name<span className="form-required" aria-hidden="true">*</span></span>
        <input
          className="form-input"
          type="text"
          placeholder="Client name"
          value={value.name}
          onChange={update('name')}
          disabled={disabled}
        />
      </label>

      <label className="form-field">
        <span className="form-label">Age<span className="form-required" aria-hidden="true">*</span></span>
        <input
          className="form-input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={`${MIN_AGE}–${MAX_AGE}`}
          value={value.age}
          onChange={update('age')}
          disabled={disabled}
          aria-invalid={ageInvalid}
        />
        {ageInvalid ? (
          <span className="form-field-error">
            Age must be between {MIN_AGE} and {MAX_AGE}
          </span>
        ) : null}
      </label>

      <label className="form-field">
        <span className="form-label">Gender<span className="form-required" aria-hidden="true">*</span></span>
        <div className="form-select-wrap">
          <select className="form-input form-select" value={value.gender} onChange={update('gender')} disabled={disabled}>
            <option value="" disabled>
              Select gender
            </option>
            {genderOptions.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <Chevron />
        </div>
      </label>

      {hideReferredBy ? null : (
        <label className="form-field">
          <span className="form-label">Ref by</span>
          <div className="form-select-wrap">
            <select
              className="form-input form-select"
              value={value.referredBy}
              onChange={(e) => onChange({ ...value, referredBy: e.target.value, referrerId: null })}
              disabled={disabled}
            >
              {baseOptions.map((o) => (
                <option key={o} value={o}>
                  {REFERRED_BY_LABELS[o] ?? o}
                </option>
              ))}
              {otherCurrent ? <option value={otherCurrent}>{otherCurrent}</option> : null}
            </select>
            <Chevron />
          </div>
        </label>
      )}

      {!hideReferredBy && pickTrainee ? (
        <label className="form-field">
          <span className="form-label">
            Trainee
            <span className="form-required" aria-hidden="true">*</span>
          </span>
          <div className="form-select-wrap">
            <select
              className="form-input form-select"
              value={value.referrerId ?? ''}
              onChange={(e) => onChange({ ...value, referrerId: e.target.value ? Number(e.target.value) : null })}
              disabled={disabled}
            >
              <option value="">{people.length ? 'Select trainee' : 'No trainees assigned to you'}</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <Chevron />
          </div>
        </label>
      ) : null}

      <label className="form-field">
        <span className="form-label">Report Type<span className="form-required" aria-hidden="true">*</span></span>
        {typedPrice ? (
          <>
            <input
              className="form-input"
              type="text"
              inputMode="numeric"
              placeholder={prices.map(formatPrice).join(' / ')}
              value={value.mrp.replace(/[^\d]/g, '')}
              onChange={(e) => {
                setPriceTouched(false);
                onChange({ ...value, mrp: e.target.value.replace(/\D/g, '').slice(0, 5) });
              }}
              onBlur={() => setPriceTouched(true)}
              disabled={disabled}
              aria-invalid={priceInvalid}
            />
            {priceInvalid ? (
              <span className="form-field-error">Enter one of {prices.map(formatPrice).join(', ')}</span>
            ) : null}
          </>
        ) : (
          <div className="form-select-wrap">
            <select className="form-input form-select" value={value.mrp} onChange={update('mrp')} disabled={disabled}>
              <option value="" disabled>
                Choose report
              </option>
              {prices.map((price) => (
                <option key={price} value={formatPrice(price)}>
                  {formatPrice(price)}
                </option>
              ))}
              {keepCurrent ? <option value={keepCurrent}>{keepCurrent}</option> : null}
            </select>
            <Chevron />
          </div>
        )}
      </label>

      {canHidePrice ? (
        <div className="form-field">
          <span className="form-label">Price on report</span>
          <label className="form-check">
            <input
              type="checkbox"
              checked={Boolean(value.hidePrice)}
              onChange={(e) => onChange({ ...value, hidePrice: e.target.checked })}
              disabled={disabled}
            />
            Hide price
          </label>
        </div>
      ) : null}
    </div>
  );
}
