import { parseBillingDigits } from './adminProfileForm';

type BillingSlabFieldProps = {
  value: string;
  onChange: (digits: string) => void;
  label?: string;
};

/** Preset from the subscription; admins can override the number here. */
export function BillingSlabField({ value, onChange, label = 'Billing %' }: BillingSlabFieldProps) {
  return (
    <label className="form-field">
      <span className="form-label">{label}</span>
      <input
        className="form-input"
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={value}
        onChange={(e) => onChange(parseBillingDigits(e.target.value))}
        placeholder="e.g. 35"
      />
    </label>
  );
}
