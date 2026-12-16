import type { ReactNode } from 'react';

type FormSelectProps = {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
};

/** Labelled pill dropdown in the app's form style (chevron, muted fill, focus ring). */
export function FormSelect({ label, value, onChange, options, placeholder, disabled, required, className }: FormSelectProps) {
  return (
    <label className={`form-field ${className ?? ''}`}>
      <span className="form-label">
        {label}
        {required ? <span className="form-required" aria-hidden="true">*</span> : null}
      </span>
      <div className="form-select-wrap">
        <select className="form-input form-select" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <svg className="form-select-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
    </label>
  );
}
