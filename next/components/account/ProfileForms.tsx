'use client';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/storefront/Icon';
import PhoneField from '@/components/checkout/PhoneField';
import { validPhone } from '@/lib/phone-countries';
import type { Customer } from '@/lib/account-types';
import PasswordInput from './PasswordInput';
import { passwordLabels, passwordScore, postAccount, validateForm, type FieldErrors } from './account-forms';
import { useToast } from './OrderActions';

function Field({ label, name, errors, wide, children }: { label: string; name: string; errors: FieldErrors; wide?: boolean; children: ReactNode }) {
  return <label className={`checkout-field${wide ? ' checkout-field--wide' : ''}${errors[name] ? ' has-error' : ''}`}><span>{label}</span>{children}<small data-field-error>{errors[name] ?? ''}</small></label>;
}

/**
 * html/src/components/account/profile.ejs: personal details, password, the news preference and
 * «Вихід і видалення». Order emails are always sent and SMS waits for a provider (owner decision 2026-10-16).
 */
export default function ProfileForms({ customer }: { customer: Customer }) {
  const router = useRouter();
  const [toast, show] = useToast();
  const [profile, setProfile] = useState({ firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone, email: customer.email, password: '' });
  const [savedEmail, setSavedEmail] = useState(customer.email);
  const [news, setNews] = useState(customer.news);
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState<Record<string, FieldErrors>>({});
  const [busy, setBusy] = useState('');
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const emailChanged = profile.email.trim().toLowerCase() !== savedEmail.toLowerCase();

  async function run(name: string, action: () => Promise<void>) {
    setBusy(name);
    try { await action(); } catch (error) { show(error instanceof Error ? error.message : 'Не вдалося зберегти зміни.'); } finally { setBusy(''); }
  }
  function checked(form: HTMLFormElement, name: string, extra: FieldErrors = {}) {
    const found = { ...validateForm(form), ...extra };
    setErrors((current) => ({ ...current, [name]: found }));
    return !Object.keys(found).length;
  }
  const saveProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!checked(event.currentTarget, 'profile', profile.phone && !validPhone(profile.phone) ? { phone: 'Перевірте номер телефону: код країни та всі цифри' } : {})) return;
    void run('profile', async () => {
      const { customer: updated } = await postAccount<{ customer: Customer }>('profile', profile);
      setSavedEmail(updated.email);
      setProfile((current) => ({ ...current, password: '' }));
      show('Дані збережено');
      router.refresh();
    });
  };
  const changePassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!checked(form, 'password')) return;
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    void run('password', async () => {
      await postAccount('password-change', { current: data.current, next: data.next });
      form.reset(); setNext('');
      show('Пароль оновлено. На інших пристроях потрібно буде увійти знову.');
    });
  };
  const toggleNews = (value: boolean) => {
    setNews(value);
    void run('news', async () => {
      try { await postAccount('notifications', { news: value }); show('Налаштування сповіщень збережено'); } catch (error) { setNews(!value); throw error; }
    });
  };
  const deleteAccount = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!checked(form, 'delete')) return;
    void run('delete', async () => {
      await postAccount('delete', { password: new FormData(form).get('password') });
      location.assign('/');
    });
  };
  const clear = (name: string) => (event: FormEvent<HTMLFormElement>) => {
    const field = (event.target as HTMLInputElement).name;
    if (errors[name]?.[field]) setErrors((current) => { const { [field]: _removed, ...rest } = current[name]; return { ...current, [name]: rest }; });
  };
  const e = (name: string) => errors[name] ?? {};

  return <div className="account-profile">
    <form className="checkout-card account-form" noValidate onSubmit={saveProfile} onInput={clear('profile')}>
      <div className="checkout-card-heading"><span>01</span><div><small>Особисті дані</small><h2>Як до вас звертатися?</h2></div></div>
      <div className="checkout-fields">
        <Field label="Ім’я *" name="firstName" errors={e('profile')}><input name="firstName" autoComplete="given-name" required maxLength={60} value={profile.firstName} onChange={(event) => setProfile({ ...profile, firstName: event.target.value })} /></Field>
        <Field label="Прізвище *" name="lastName" errors={e('profile')}><input name="lastName" autoComplete="family-name" required maxLength={60} value={profile.lastName} onChange={(event) => setProfile({ ...profile, lastName: event.target.value })} /></Field>
        <PhoneField name="phone" label="Телефон *" value={profile.phone} invalid={!!e('profile').phone} error={e('profile').phone ?? ''} onChange={(phone) => setProfile({ ...profile, phone })} />
        <Field label="Email *" name="email" errors={e('profile')}><input name="email" type="email" autoComplete="email" required value={profile.email} onChange={(event) => setProfile({ ...profile, email: event.target.value })} /></Field>
        {emailChanged && <Field label="Поточний пароль * (щоб змінити email)" name="password" errors={e('profile')} wide><PasswordInput name="password" autoComplete="current-password" required value={profile.password} onChange={(event) => setProfile({ ...profile, password: event.target.value })} /></Field>}
      </div>
      <p className="checkout-panel-hint"><Icon name="sparkles" /> Ім’я отримувача на Новій пошті вказується кирилицею.</p>
      <div className="account-form-actions"><button className="button button-dark" type="submit" disabled={busy === 'profile'}>Зберегти зміни <Icon name="check" /></button></div>
    </form>

    <form className="checkout-card account-form" noValidate onSubmit={changePassword} onInput={clear('password')}>
      <div className="checkout-card-heading"><span>02</span><div><small>Безпека</small><h2>Змінити пароль</h2></div></div>
      <div className="checkout-fields">
        <Field label="Поточний пароль *" name="current" errors={e('password')} wide><PasswordInput name="current" autoComplete="current-password" required /></Field>
        <Field label="Новий пароль *" name="next" errors={e('password')}><PasswordInput name="next" autoComplete="new-password" minLength={8} required meter value={next} onChange={(event) => setNext(event.target.value)} /></Field>
        <Field label="Повторіть пароль *" name="repeat" errors={e('password')}><PasswordInput name="repeat" autoComplete="new-password" required repeat /></Field>
      </div>
      <div className="password-meter" data-score={passwordScore(next)} aria-live="polite"><span></span><span></span><span></span><small>{passwordLabels[passwordScore(next)]}</small></div>
      <div className="account-form-actions"><button className="button button-dark" type="submit" disabled={busy === 'password'}>Оновити пароль <Icon name="key-round" /></button></div>
    </form>

    <form className="checkout-card account-form" onSubmit={(event) => event.preventDefault()}>
      <div className="checkout-card-heading"><span>03</span><div><small>Сповіщення</small><h2>Що вам надсилати?</h2></div></div>
      <ul className="account-toggles">
        <li><label><span className="account-toggle-copy"><Icon name="bell" /><span><strong>Новинки та добірки</strong><small>Не частіше ніж раз на тиждень</small></span></span><input type="checkbox" role="switch" name="news" checked={news} disabled={busy === 'news'} onChange={(event) => toggleNews(event.target.checked)} /><span className="account-switch" aria-hidden="true"></span></label></li>
      </ul>
      <p className="checkout-panel-hint"><Icon name="mail" /> Листи про замовлення — підтвердження, оплату й номер ТТН — надсилаємо завжди.</p>
    </form>

    <section className="checkout-card account-danger" aria-labelledby="danger-title">
      <div className="checkout-card-heading"><span>04</span><div><small>Акаунт</small><h2 id="danger-title">Вихід і видалення</h2></div></div>
      <div className="account-danger-row">
        <p>Вийти з кабінету на всіх пристроях, де ви входили.</p>
        <button className="button button-outline" type="button" disabled={busy === 'logout'} onClick={() => run('logout', async () => { await postAccount('logout-all'); location.assign('/account/login'); })}>Вийти всюди <Icon name="log-out" /></button>
      </div>
      <div className="account-danger-row">
        <p>Видалити акаунт і збережені адреси. Історія замовлень зберігається, як вимагає облік продажів.</p>
        <button className="button account-button-danger" type="button" onClick={() => { setErrors((current) => ({ ...current, delete: {} })); deleteDialog.current?.showModal(); }}>Видалити акаунт <Icon name="trash" /></button>
      </div>
    </section>

    <dialog className="account-dialog account-dialog--small" ref={deleteDialog} aria-labelledby="delete-title">
      <form className="account-dialog-form" noValidate onSubmit={deleteAccount} onInput={clear('delete')}>
        <div className="account-dialog-head"><div><span className="eyebrow">НЕЗВОРОТНА ДІЯ</span><h2 id="delete-title">Видалити акаунт?</h2></div><button className="dialog-close" type="button" onClick={() => deleteDialog.current?.close()} aria-label="Закрити"><Icon name="x" /></button></div>
        <p>Ми видалимо ваші дані для входу, адреси та обране. Цю дію не можна скасувати.</p>
        <Field label="Пароль для підтвердження *" name="password" errors={e('delete')} wide><PasswordInput name="password" autoComplete="current-password" required /></Field>
        <div className="account-dialog-actions"><button className="button button-outline" type="button" onClick={() => deleteDialog.current?.close()}>Залишитися</button><button className="button account-button-danger" type="submit" disabled={busy === 'delete'}>Так, видалити</button></div>
      </form>
    </dialog>
    {toast}
  </div>;
}
