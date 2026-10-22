'use client';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import PasswordInput from './PasswordInput';
import PhoneField from '@/components/checkout/PhoneField';
import { validPhone } from '@/lib/phone-countries';
import { passwordLabels, passwordScore, postAccount, validateForm, type FieldErrors } from './account-forms';

type View = 'login' | 'register' | 'forgot' | 'reset';
type Status = { text: string; error?: boolean };
export type ResetLink = { login: string; key: string; valid: boolean };

function Field({ label, name, errors, wide, children }: { label: string; name: string; errors: FieldErrors; wide?: boolean; children: ReactNode }) {
  return <label className={`checkout-field${wide ? ' checkout-field--wide' : ''}${errors[name] ? ' has-error' : ''}`}><span>{label}</span>{children}<small>{errors[name] ?? ''}</small></label>;
}

function PasswordMeter({ value }: { value: string }) {
  const score = passwordScore(value);
  return <div className="password-meter" data-score={score} aria-live="polite"><span></span><span></span><span></span><small>{passwordLabels[score]}</small></div>;
}

/** Sign-in card from html/src/components/account/auth.ejs: sign in, register, forgotten password, new password. */
export default function AuthView({ next, reset }: { next: string; reset: ResetLink | null }) {
  const [view, setView] = useState<View>(reset ? 'reset' : 'login');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<Status>({ text: '' });
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const card = useRef<HTMLDivElement>(null);
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => { if (location.hash === '#register') setView('register'); }, []);

  const show = (name: View, focus = true) => {
    setView(name); setErrors({}); setStatus({ text: '' }); setPassword('');
    if (focus) requestAnimationFrame(() => card.current?.querySelector<HTMLInputElement>('form:not([hidden], [hidden] *) input')?.focus({ preventScroll: true }));
  };
  const tabKeys = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const target = view === 'register' ? 'login' : 'register';
    tabs.current[target]?.focus();
    show(target);
  };
  const clearError = (event: FormEvent<HTMLFormElement>) => {
    const name = (event.target as HTMLInputElement).name;
    if (errors[name]) setErrors(({ [name]: _removed, ...rest }) => rest);
  };

  async function submit(event: FormEvent<HTMLFormElement>, action: string, success: string) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const found = validateForm(form);
    if (action === 'register' && phone && !validPhone(phone)) found.phone = 'Перевірте номер телефону: код країни та всі цифри';
    setErrors(found);
    if (Object.keys(found).length) return;
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    // The phone field shows national digits; the full number with its country code comes from state.
    const body: Record<string, unknown> = { ...data, phone, remember: data.remember === 'on', consent: data.consent === 'on' };
    if (action === 'reset' && reset) Object.assign(body, { login: reset.login, key: reset.key });
    setBusy(true);
    setStatus({ text: '' });
    try {
      await postAccount(action, body);
      setStatus({ text: success });
      if (action !== 'forgot') location.assign(next);
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : 'Не вдалося виконати запит.', error: true });
    } finally {
      setBusy(false);
    }
  }

  const statusLine = <p className={`auth-status${status.error ? ' is-error' : ''}`} aria-live="polite">{status.text}</p>;
  const tab = (name: 'login' | 'register', label: string) => {
    const selected = view === name || (name === 'login' && view !== 'register');
    return <button type="button" role="tab" id={`tab-${name}`} aria-controls={`panel-${name}`} aria-selected={selected} tabIndex={selected ? 0 : -1} ref={(node) => { tabs.current[name] = node; }} onClick={() => show(name)} onKeyDown={tabKeys}>{label}</button>;
  };

  return <section className="container account-auth">
    <nav className="breadcrumbs" aria-label="Навігаційний ланцюжок"><Link href="/">Головна</Link><span>/</span><span>Вхід</span></nav>
    <div className="auth-layout">
      <div className="auth-pouch">
        <div className="auth-pouch-brand" aria-hidden="true">Baby<span>Kangaroo</span></div>
        <span className="eyebrow">ОСОБИСТИЙ КАБІНЕТ</span>
        <h1>Своя кишенька для всього, що ви любите<span className="red-dot">.</span></h1>
        <ul className="auth-benefits">
          <li><span><Icon name="truck" /></span><div><strong>Шлях кожного замовлення</strong><small>Статус і номер ТТН в одному місці</small></div></li>
          <li><span><Icon name="heart" /></span><div><strong>Обране на всіх пристроях</strong><small>Зберігайте ідеї для дитячої й повертайтеся до них</small></div></li>
          <li><span><Icon name="map-pin" /></span><div><strong>Оформлення в кілька кліків</strong><small>Збережені дані й адреси Нової пошти</small></div></li>
        </ul>
        <div className="auth-hops" aria-hidden="true"><i></i><i></i><i></i></div>
      </div>

      <div className="auth-card" ref={card} data-view={view === 'forgot' ? 'reset' : view}>
        <div className="auth-tabs" role="tablist" aria-label="Вхід або реєстрація">{tab('login', 'Вхід')}{tab('register', 'Реєстрація')}</div>

        <div id="panel-login" role="tabpanel" aria-labelledby="tab-login" hidden={view !== 'login'}>
        <form className="auth-panel" noValidate onInput={clearError} onSubmit={(event) => submit(event, 'login', 'Вхід виконано. Переходимо до кабінету…')}>
          <h2>З поверненням!</h2>
          <p className="auth-lead">Увійдіть, щоб побачити замовлення та обране.</p>
          <Field label="Email або логін *" name="login" errors={errors}><input name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="name@email.com" required maxLength={100} aria-invalid={!!errors.login} /></Field>
          <Field label="Пароль *" name="password" errors={errors}><PasswordInput name="password" autoComplete="current-password" required aria-invalid={!!errors.password} /></Field>
          <div className="auth-row"><label className="account-check"><input type="checkbox" name="remember" defaultChecked /><span></span>Запам’ятати мене</label><button className="auth-link" type="button" onClick={() => show('forgot')}>Забули пароль?</button></div>
          <button className="button button-dark auth-submit" type="submit" disabled={busy}>Увійти <Icon name="arrow-right" /></button>
          {statusLine}
        </form>
        </div>

        <div id="panel-register" role="tabpanel" aria-labelledby="tab-register" hidden={view !== 'register'}>
        <form className="auth-panel" noValidate onInput={clearError} onSubmit={(event) => submit(event, 'register', 'Кабінет створено. Переходимо…')}>
          <h2>Створімо кабінет</h2>
          <p className="auth-lead">Хвилина — і всі замовлення будуть під рукою.</p>
          <div className="checkout-fields">
            <Field label="Ім’я *" name="firstName" errors={errors}><input name="firstName" autoComplete="given-name" placeholder="Олена" required maxLength={80} aria-invalid={!!errors.firstName} /></Field>
            <Field label="Прізвище *" name="lastName" errors={errors}><input name="lastName" autoComplete="family-name" placeholder="Коваль" required maxLength={80} aria-invalid={!!errors.lastName} /></Field>
            <Field label="Email *" name="email" errors={errors} wide><input name="email" type="email" autoComplete="email" placeholder="name@email.com" required aria-invalid={!!errors.email} /></Field>
            <PhoneField name="phone" label="Телефон" value={phone} required={false} wide invalid={!!errors.phone} error={errors.phone ?? ''} onChange={(value) => { setPhone(value); if (errors.phone) setErrors(({ phone: _removed, ...rest }) => rest); }} />
            <Field label="Пароль *" name="password" errors={errors} wide><PasswordInput name="password" autoComplete="new-password" minLength={8} required meter value={password} onChange={(event) => setPassword(event.target.value)} aria-invalid={!!errors.password} /></Field>
          </div>
          <PasswordMeter value={password} />
          <label className={`account-check auth-consent${errors.consent ? ' has-error' : ''}`}><input type="checkbox" name="consent" required /><span></span>Погоджуюся з <Link href="/legal#public-offer">умовами</Link> та <Link href="/legal#privacy-policy">політикою конфіденційності</Link></label>
          <button className="button button-dark auth-submit" type="submit" disabled={busy}>Створити кабінет <Icon name="arrow-right" /></button>
          {statusLine}
        </form>
        </div>

        <form className="auth-panel" hidden={view !== 'forgot'} noValidate onInput={clearError} onSubmit={(event) => submit(event, 'forgot', 'Якщо такий email зареєстровано, ми надіслали посилання. Перевірте пошту.')}>
          <button className="auth-link auth-back" type="button" onClick={() => show('login')}><Icon name="arrow-left" /> До входу</button>
          <h2>Відновлення пароля</h2>
          <p className="auth-lead">Надішлемо посилання для нового пароля на вашу пошту.</p>
          <Field label="Email *" name="email" errors={errors}><input name="email" type="email" autoComplete="email" placeholder="name@email.com" required aria-invalid={!!errors.email} /></Field>
          <button className="button button-dark auth-submit" type="submit" disabled={busy}>Надіслати посилання <Icon name="mail" /></button>
          {statusLine}
        </form>

        {reset && <form className="auth-panel" hidden={view !== 'reset'} noValidate onInput={clearError} onSubmit={(event) => submit(event, 'reset', 'Пароль змінено. Переходимо до кабінету…')}>
          <button className="auth-link auth-back" type="button" onClick={() => show('login')}><Icon name="arrow-left" /> До входу</button>
          <h2>Новий пароль</h2>
          {reset.valid ? <>
            <p className="auth-lead">Придумайте новий пароль для кабінету. Після зміни ми вийдемо з кабінету на інших пристроях.</p>
            <Field label="Новий пароль *" name="password" errors={errors}><PasswordInput name="password" autoComplete="new-password" minLength={8} required meter value={password} onChange={(event) => setPassword(event.target.value)} aria-invalid={!!errors.password} /></Field>
            <PasswordMeter value={password} />
            <Field label="Повторіть пароль *" name="repeat" errors={errors}><PasswordInput name="repeat" autoComplete="new-password" required repeat aria-invalid={!!errors.repeat} /></Field>
            <button className="button button-dark auth-submit" type="submit" disabled={busy}>Зберегти пароль <Icon name="check" /></button>
            {statusLine}
          </> : <>
            <p className="auth-lead">Посилання застаріло або вже використане. Надішліть нове — це займе хвилину.</p>
            <button className="button button-dark auth-submit" type="button" onClick={() => show('forgot')}>Надіслати нове посилання <Icon name="mail" /></button>
          </>}
        </form>}

        <div className="auth-guest"><span>Не хочете реєструватися?</span><Link href="/cart">Оформити як гість <Icon name="arrow-right" /></Link></div>
      </div>
    </div>
  </section>;
}
