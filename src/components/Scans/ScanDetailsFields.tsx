import type { ScanDetails } from './scanTypes';
import { useCurrentMember } from '../Auth/MemberContext';
import {
  CLIENT_PRICE_MAX,
  CLIENT_PRICE_MIN,
  allowedPackages,
  canSetClientPrice,
  memberTypeOf,
} from '../Reports/reportPackages';
import {
  BASE_REFERRED_BY,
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
  /** Mentor trainee directory names for Referred by */
  traineeNames?: string[];
  disabled?: boolean;
  className?: string;
  /** Trainee uploads are always referred by the trainee, so the field is hidden. */
  hideReferredBy?: boolean;
};

export function ScanDetailsFields({
  scanId,
  scanIdPlaceholder,
  value,
  onChange,
  traineeNames = [],
  disabled = false,
  className = 'form-grid',
  hideReferredBy = false,
}: ScanDetailsFieldsProps) {
  const baseOptions = BASE_REFERRED_BY as readonly string[];
  const traineeOptions = traineeNames.filter((name) => name && !baseOptions.includes(name));
  const otherCurrent =
    value.referredBy && !baseOptions.includes(value.referredBy) && !traineeOptions.includes(value.referredBy)
      ? value.referredBy
      : null;
  const ageInvalid = value.age.trim().length > 0 && !isValidAge(value.age);
  const memberType = memberTypeOf(useCurrentMember());
  const packages = allowedPackages(memberType);
  const keepCurrent = value.mrp && !packages.some((pkg) => pkg.mrp === value.mrp) ? value.mrp : null;
  const showClientPrice = canSetClientPrice(memberType);
  const clientPrice = Number((value.clientPrice ?? '').replace(/[^\d.]/g, ''));
  const clientPriceInvalid =
    Boolean(value.clientPrice?.trim()) && !(clientPrice >= CLIENT_PRICE_MIN && clientPrice <= CLIENT_PRICE_MAX);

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
      <label className="form-field">
        <span className="form-label">Scan Id</span>
        <input className="form-input" type="text" value={scanId} placeholder={scanIdPlaceholder} readOnly disabled />
      </label>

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
        <span className="form-label">Referred By</span>
        <div className="form-select-wrap">
          <select className="form-input form-select" value={value.referredBy} onChange={update('referredBy')} disabled={disabled}>
            {baseOptions.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
            {traineeOptions.length > 0 ? (
              <optgroup label="My consultants">
                {traineeOptions.map((name) => (
                  <option key={`trainee-${name}`} value={name}>
                    {name}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {otherCurrent ? <option value={otherCurrent}>{otherCurrent}</option> : null}
          </select>
          <Chevron />
        </div>
      </label>
      )}

      <label className="form-field">
        <span className="form-label">Report Type<span className="form-required" aria-hidden="true">*</span></span>
        <div className="form-select-wrap">
          <select className="form-input form-select" value={value.mrp} onChange={update('mrp')} disabled={disabled}>
            <option value="" disabled>
              Choose package
            </option>
            {packages.map((pkg) => (
              <option key={pkg.id} value={pkg.mrp}>
                {pkg.mrp}
              </option>
            ))}
            {keepCurrent ? <option value={keepCurrent}>{keepCurrent}</option> : null}
          </select>
          <Chevron />
        </div>
      </label>

      {showClientPrice ? (
        <label className="form-field">
          <span className="form-label">Your price (optional)</span>
          <input
            className="form-input"
            type="number"
            inputMode="numeric"
            min={CLIENT_PRICE_MIN}
            max={CLIENT_PRICE_MAX}
            placeholder={`₹${CLIENT_PRICE_MIN.toLocaleString('en-IN')} to ₹${CLIENT_PRICE_MAX.toLocaleString('en-IN')}`}
            value={(value.clientPrice ?? '').replace(/[^\d.]/g, '')}
            onChange={(e) => onChange({ ...value, clientPrice: e.target.value })}
            disabled={disabled}
            aria-invalid={clientPriceInvalid}
          />
          {clientPriceInvalid ? (
            <span className="form-field-error">
              Enter a price between ₹{CLIENT_PRICE_MIN.toLocaleString('en-IN')} and ₹{CLIENT_PRICE_MAX.toLocaleString('en-IN')}
            </span>
          ) : null}
        </label>
      ) : null}
    </div>
  );
}
