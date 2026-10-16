'use client';
import { useState, type InputHTMLAttributes } from 'react';
import Icon from '@/components/storefront/Icon';

/** Password input with the show/hide toggle from the reference (`.password-field`). */
export default function PasswordInput(props: InputHTMLAttributes<HTMLInputElement> & { meter?: boolean; repeat?: boolean }) {
  const { meter, repeat, ...input } = props;
  const [shown, setShown] = useState(false);
  return <span className="password-field">
    <input {...input} type={shown ? 'text' : 'password'} {...(meter ? { 'data-password-meter': '' } : {})} {...(repeat ? { 'data-password-repeat': '' } : {})} />
    <button type="button" aria-label={shown ? 'Сховати пароль' : 'Показати пароль'} onClick={() => setShown(!shown)}><Icon name={shown ? 'eye-off' : 'eye'} /></button>
  </span>;
}
