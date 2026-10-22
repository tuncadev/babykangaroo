'use client';
import { useState } from 'react';
import * as Flags from 'country-flag-icons/react/3x2';
import Select, { type SelectOption } from '@/components/storefront/Select';
import { formatNational, joinPhone, nationalDigits, phoneCountries, splitPhone } from '@/lib/phone-countries';
const flag = (code: string) => { const Flag = Flags[code as keyof typeof Flags]; return Flag ? <span className="phone-field__flag" aria-hidden="true"><Flag /></span> : null; };
const options: SelectOption[] = phoneCountries.map((country) => ({ value: country.code, label: country.name, hint: country.dial, short: country.dial, prefix: flag(country.code) }));
type Props = { name: string; label: string; value: string; invalid: boolean; error: string; onChange: (phone: string) => void; required?: boolean; wide?: boolean };
/** Phone with a country code picker (flags, Ukraine +380 preselected); the value stays one string such as "+380 67 000 00 00". */
export default function PhoneField({ name, label, value, invalid, error, onChange, required = true, wide = false }: Props) {
  const [code, setCode] = useState('UA');
  const parsed = splitPhone(value, code);
  const country = value ? parsed.country : phoneCountries.find((item) => item.code === code)!;
  const national = value ? parsed.national : '';
  const type = (text: string) => {
    // A full number (typed or autofilled with +) picks its own country.
    if (text.trim().startsWith('+')) { const full = splitPhone(text, code); setCode(full.country.code); onChange(joinPhone(full.country, nationalDigits(full.national, full.country))); return; }
    onChange(joinPhone(country, nationalDigits(text, country)));
  };
  return <div className={`checkout-field${wide ? ' checkout-field--wide' : ''}${invalid ? ' has-error' : ''}`}>
    <label htmlFor={`${name}-input`}>{label}</label>
    <div className="phone-field">
      <Select className="phone-field__country" label="Код країни" value={country.code} options={options}
        onChange={(code) => { const next = phoneCountries.find((item) => item.code === code)!; setCode(code); onChange(joinPhone(next, nationalDigits(national, next))); }} />
      <input id={`${name}-input`} name={name} type="tel" autoComplete="tel" inputMode="tel" required={required} placeholder={country.code === 'UA' ? '67 000 00 00' : formatNational('0'.repeat(country.digits[1]), country)} aria-invalid={invalid}
        aria-required={required || undefined} aria-describedby={invalid ? `${name}-error` : undefined}
        value={formatNational(national, country)} onChange={(event) => type(event.target.value)} />
    </div>
    <small id={`${name}-error`} data-field-error>{invalid ? error : ''}</small>
  </div>;
}
