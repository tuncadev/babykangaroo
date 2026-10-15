'use client';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from '@/components/storefront/Icon';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import { CYRILLIC_NAME, emptyDetails, invalidFields, type CheckoutDetails } from '@/lib/checkout-types';
import CheckoutSummary from './CheckoutSummary';
import { loadDetails, saveDetails } from './checkout-storage';
import NovaPoshtaField from './NovaPoshtaField';
import PhoneField from './PhoneField';
import type { NovaPoshtaPage } from '@/lib/nova-poshta';
async function lookup(path: string): Promise<NovaPoshtaPage> {
  const response = await fetch(path);
  if (!response.ok) throw new Error('lookup failed');
  return response.json();
}
type Field = keyof CheckoutDetails;
const cyrillic = 'Нова пошта приймає лише ім’я кирилицею. Введіть його українською.';
const messages: Partial<Record<Field, string>> = { firstName: cyrillic, lastName: cyrillic, phone: 'Перевірте номер телефону: код країни та всі цифри', email: 'Перевірте адресу email', city: 'Оберіть місто зі списку', branch: 'Оберіть відділення або поштомат зі списку' };
/** Step 2 (html/src/components/delivery-content.ejs): contact details and Nova Poshta delivery. */
export default function DeliveryForm() {
  const router = useRouter();
  const { cart, cartReady } = useCommerce();
  const [details, setDetails] = useState<CheckoutDetails>(emptyDetails);
  const [errors, setErrors] = useState<Field[]>([]);
  const [status, setStatus] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  useEffect(() => { const saved = loadDetails(); if (saved) setDetails(saved); }, []);
  const update = (patch: Partial<CheckoutDetails>, field: Field) => { setDetails((current) => ({ ...current, ...patch })); setErrors((current) => current.filter((item) => item !== field)); };
  const set = (field: Field, value: string) => {
    update({ [field]: value }, field);
    // Names: say at once that Latin letters will not be accepted.
    if ((field === 'firstName' || field === 'lastName') && value.trim() && !CYRILLIC_NAME.test(value.trim())) setErrors((current) => [...current, field]);
  };
  const searchCities = useCallback((query: string) => lookup(`/api/nova-poshta/cities?query=${encodeURIComponent(query)}`), []);
  const cityRef = details.cityRef;
  const searchBranches = useCallback((query: string, page: number) => lookup(`/api/nova-poshta/branches?city=${cityRef}&page=${page}&query=${encodeURIComponent(query)}`), [cityRef]);
  const field = (name: Field, label: string, props: Record<string, string | boolean> = {}, wide = false): ReactNode => {
    const invalid = errors.includes(name);
    return <label className={`checkout-field${wide ? ' checkout-field--wide' : ''}${invalid ? ' has-error' : ''}`}>
      <span>{label}</span>
      <input name={name} value={details[name]} onChange={(event) => set(name, event.target.value)} aria-invalid={invalid} {...props} />
      <small data-field-error>{invalid ? (details[name].trim() && messages[name]) || 'Заповніть це поле' : ''}</small>
    </label>;
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const invalid = invalidFields(details);
    setErrors(invalid);
    if (invalid.length) {
      setStatus({ tone: 'error', text: 'Перевірте обов’язкові поля перед переходом до оплати.' });
      document.querySelector<HTMLInputElement>(`.delivery-content [name="${invalid[0]}"]`)?.focus();
      return;
    }
    saveDetails(details);
    setStatus({ tone: 'success', text: 'Дані доставки збережено. Переходимо до оплати…' });
    router.push('/checkout/payment');
  };
  if (cartReady && cart && !cart.items.length) return <section className="section delivery-content container"><p className="checkout-review-missing">У кошику немає товарів. <Link href="/catalog">Перейдіть до каталогу</Link>.</p></section>;
  const courier = details.delivery === 'courier';
  const method = (value: 'branch' | 'courier', icon: string, title: string, red = false) => <label className={`delivery-method${details.delivery === value ? ' is-selected' : ''}`}>
    <input type="radio" name="delivery" value={value} checked={details.delivery === value} onChange={() => set('delivery', value)} /><span className="delivery-method-radio" />
    <span className={`delivery-method-icon${red ? ' delivery-method-icon--red' : ''}`}><Icon name={icon} /></span>
    <span className="delivery-method-copy"><strong>{title}</strong><small>Нова пошта · 1–3 робочі дні</small></span><strong>Безкоштовно</strong>
  </label>;
  return <section className="section delivery-content container">
    <div className="checkout-layout">
      <form className="checkout-form" noValidate onSubmit={submit}>
        <section className="checkout-card">
          <div className="checkout-card-heading"><span>01</span><div><small>Контактні дані</small><h2>Хто отримує замовлення?</h2></div></div>
          <div className="checkout-fields">
            {field('firstName', 'Ім’я *', { autoComplete: 'given-name', placeholder: 'Олена', required: true })}
            {field('lastName', 'Прізвище *', { autoComplete: 'family-name', placeholder: 'Коваль', required: true })}
            <PhoneField name="phone" label="Телефон *" value={details.phone} invalid={errors.includes('phone')} error={details.phone ? messages.phone! : 'Заповніть це поле'} onChange={(phone) => set('phone', phone)} />
            {field('email', 'Email *', { type: 'email', autoComplete: 'email', placeholder: 'name@email.com', required: true })}
          </div>
        </section>
        <section className="checkout-card">
          <div className="checkout-card-heading"><span>02</span><div><small>Спосіб отримання</small><h2>Як доставити меблі?</h2></div></div>
          <div className="delivery-methods" role="radiogroup" aria-label="Спосіб доставки">
            {method('branch', 'store', 'Відділення або поштомат')}
            {method('courier', 'truck', 'Кур’єр за адресою', true)}
          </div>
          <div className="checkout-panel">
            <div className="checkout-fields">
              <NovaPoshtaField name="city" label="Місто *" placeholder="Почніть вводити назву, наприклад Київ" minChars={2} value={details.city} selected={!!details.cityRef}
                invalid={errors.includes('city')} error={messages.city!} search={searchCities}
                onType={(text) => update({ city: text, cityRef: '', branch: '', branchRef: '' }, 'city')}
                onSelect={(entry) => update({ city: entry.name, cityRef: entry.ref, branch: '', branchRef: '' }, 'city')} />
              {courier ? <>
                {field('street', 'Вулиця *', { autoComplete: 'address-line1', placeholder: 'Назва вулиці', required: true }, true)}
                {field('building', 'Будинок *', { placeholder: '12А', required: true })}
                {field('apartment', 'Квартира', { placeholder: '24' })}
              </> : <NovaPoshtaField name="branch" label="Відділення або поштомат *" placeholder={details.cityRef ? 'Номер або адреса відділення' : 'Спочатку оберіть місто'} minChars={0}
                disabled={!details.cityRef} value={details.branch} selected={!!details.branchRef} invalid={errors.includes('branch')} error={messages.branch!} search={searchBranches}
                onType={(text) => update({ branch: text, branchRef: '' }, 'branch')}
                onSelect={(entry) => update({ branch: entry.name, branchRef: entry.ref }, 'branch')} />}
            </div>
            {!courier && <p className="checkout-panel-hint"><Icon name="map-pin" /> Відділення та поштомати Нової пошти у вибраному місті.</p>}
          </div>
        </section>
        <section className="checkout-card checkout-card--note">
          <div className="checkout-card-heading"><span>03</span><div><small>За бажанням</small><h2>Коментар до замовлення</h2></div></div>
          <label className="checkout-field checkout-field--wide"><span className="sr-only">Коментар до замовлення</span><textarea name="note" rows={4} maxLength={1000} placeholder="Наприклад, бажаний час доставки" value={details.note} onChange={(event) => set('note', event.target.value)} /></label>
        </section>
        <div className="checkout-form-actions"><Link href="/cart">← Повернутися до кошика</Link><button className="button button-dark" type="submit">Продовжити до оплати <Icon name="arrow-right" /></button></div>
        <p className={`checkout-form-status${status ? ` is-${status.tone}` : ''}`} aria-live="polite">{status?.text}</p>
      </form>
      <CheckoutSummary eyebrow="ТВОЄ ЗАМОВЛЕННЯ">
        <div className="checkout-summary-promise"><span><Icon name="map-pin" /></span><div><strong>{courier ? 'Кур’єрська доставка' : 'Відділення Нової пошти'}</strong><small>Орієнтовно 1–3 робочі дні</small></div></div>
        <p className="checkout-summary-note">Спосіб оплати буде обрано на наступному кроці.</p>
      </CheckoutSummary>
    </div>
  </section>;
}
