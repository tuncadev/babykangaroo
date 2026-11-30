'use client';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from '@/components/storefront/Icon';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import { adBeginCheckout } from '@/lib/ads';
import { CYRILLIC_NAME, emptyDetails, invalidFields, type CheckoutDetails } from '@/lib/checkout-types';
import CheckoutSummary, { packages } from './CheckoutSummary';
import { loadDetails, saveDetails } from './checkout-storage';
import NovaPoshtaField from './NovaPoshtaField';
import PhoneField from './PhoneField';
import { searchBranches as branchLookup, searchCities } from '@/lib/nova-poshta';
import type { CartParcel } from '@/lib/commerce-types';
import type { AccountAddress } from '@/lib/account-types';
type Field = keyof CheckoutDetails;
/** The signed-in customer's profile and saved addresses (account step 6). */
export type CheckoutAccount = { email: string; firstName: string; lastName: string; phone: string; addresses: AccountAddress[] };
/** Checkout details from a saved address, keeping the account email. */
function fromAddress(account: CheckoutAccount, address: AccountAddress | undefined, current: CheckoutDetails): CheckoutDetails {
  if (!address) return { ...current, email: current.email || account.email, firstName: current.firstName || account.firstName, lastName: current.lastName || account.lastName, phone: current.phone || account.phone };
  const { delivery, firstName, lastName, phone, city, cityRef, branch, branchRef, street, building, apartment } = address;
  return { ...current, email: current.email || account.email, delivery, firstName, lastName, phone, city, cityRef, branch, branchRef, street, building, apartment };
}
/** Which Nova Poshta points the cart's parcel allows (shown above the branch list and in the order summary). */
function ParcelNotice({ parcel, courier }: { parcel: CartParcel; courier: boolean }) {
  const kg = (value: number) => value.toLocaleString('uk-UA', { maximumFractionDigits: 1 });
  return <div className="checkout-notice checkout-notice--info" role="note"><Icon name="package" /><div>
    <strong>Посилка: {packages(parcel.boxes, parcel.weight)}</strong>
    Найважче місце {kg(parcel.place)} кг{courier ? ' — кур’єр Нової пошти привезе всі місця до дверей.' : ` — показуємо лише відділення, які приймають таку посилку${parcel.locker ? '.' : '; поштомати не підходять.'}`}
  </div></div>;
}
const cyrillic = 'Нова пошта приймає лише ім’я кирилицею. Введіть його українською.';
const packagingUnknown = 'Бракує параметрів пакування, щоб підтвердити доставку у відділення. Оберіть доставку кур’єром або зверніться до нас.';
/** Visible field labels without the asterisk; also used to name missing fields in the status summary. */
const labels: Partial<Record<Field, string>> = { firstName: 'Ім’я', lastName: 'Прізвище', phone: 'Телефон', email: 'Email', delivery: 'Спосіб доставки', city: 'Місто', branch: 'Відділення або поштомат', street: 'Вулиця', building: 'Будинок', apartment: 'Квартира', note: 'Коментар до замовлення' };
/** Hints shown under a field (instead of example placeholders, which read as already filled); the names share one hint under the pair. */
const hints: Partial<Record<Field, string>> = { building: 'Номер будинку, корпус' };
const hintIds: Partial<Record<Field, string>> = { firstName: 'name-hint', lastName: 'name-hint', building: 'building-hint' };
const messages: Partial<Record<Field, string>> = { firstName: cyrillic, lastName: cyrillic, phone: 'Перевірте номер телефону: код країни та всі цифри', email: 'Перевірте адресу email', city: 'Оберіть місто зі списку', branch: 'Оберіть відділення або поштомат зі списку' };
/** Step 2 (html/src/components/delivery-content.ejs): contact details and Nova Poshta delivery. */
export default function DeliveryForm({ account }: { account: CheckoutAccount | null }) {
  const router = useRouter();
  const { cart, cartReady } = useCommerce();
  // One begin_checkout per visit to the delivery step, once the cart has loaded.
  const [checkoutSent, setCheckoutSent] = useState(false);
  useEffect(() => { if (checkoutSent || !cart?.items.length) return; setCheckoutSent(true); adBeginCheckout(cart); }, [cart, checkoutSent]);
  const [details, setDetails] = useState<CheckoutDetails>(emptyDetails);
  const [errors, setErrors] = useState<Field[]>([]);
  const [status, setStatus] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [chosen, setChosen] = useState('');
  useEffect(() => {
    const saved = loadDetails();
    if (saved) { setDetails(saved); return; }
    if (!account) return;
    // Nothing typed in this tab yet: start from the default address and the profile.
    const home = account.addresses.find((address) => address.isDefault);
    setDetails((current) => fromAddress(account, home, current));
    setChosen(home?.id ?? '');
  }, [account]);
  const choose = (address: AccountAddress) => { setDetails((current) => fromAddress(account!, address, current)); setChosen(address.id); setErrors([]); };
  const update = (patch: Partial<CheckoutDetails>, field: Field) => { setDetails((current) => ({ ...current, ...patch })); setErrors((current) => current.filter((item) => item !== field)); };
  const set = (field: Field, value: string) => {
    update({ [field]: value }, field);
    // Names: say at once that Latin letters will not be accepted.
    if ((field === 'firstName' || field === 'lastName') && value.trim() && !CYRILLIC_NAME.test(value.trim())) setErrors((current) => [...current, field]);
  };
  const cityRef = details.cityRef;
  const parcel = cart?.parcel ?? null;
  const packedBranchCheckout = cart?.packedBranchCheckout === true;
  const branchCheckReady = !packedBranchCheckout || parcel?.branchCheckReady === true;
  const [weight, place, locker] = [parcel?.weight ?? 0, parcel?.place ?? 0, parcel?.locker ?? false];
  const searchBranches = useCallback((query: string, page: number) => branchLookup(
    cityRef, query, page, packedBranchCheckout, weight > 0 ? { weight, place, locker } : undefined,
  ), [cityRef, packedBranchCheckout, weight, place, locker]);
  const field = (name: Field, props: Record<string, string | boolean> = {}, wide = false): ReactNode => {
    const invalid = errors.includes(name);
    const required = props.required === true;
    // The message is linked to the input while it is shown, so screen readers announce it with the field (WCAG 3.3.1); a hint stays linked.
    const describedBy = [invalid && `${name}-error`, hintIds[name]].filter(Boolean).join(' ') || undefined;
    return <label className={`checkout-field${wide ? ' checkout-field--wide' : ''}${invalid ? ' has-error' : ''}`}>
      <span>{labels[name]}{required ? ' *' : ''}</span>
      <input name={name} value={details[name]} onChange={(event) => set(name, event.target.value)} aria-invalid={invalid} aria-required={required || undefined} aria-describedby={describedBy} {...props} />
      {hints[name] && <small className="checkout-field-hint" id={`${name}-hint`}>{hints[name]}</small>}
      <small id={`${name}-error`} data-field-error>{invalid ? (details[name].trim() && messages[name]) || 'Заповніть це поле' : ''}</small>
    </label>;
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (details.delivery === 'branch' && !branchCheckReady) {
      setStatus({ tone: 'error', text: cartReady ? packagingUnknown : 'Зачекайте, поки ми перевіримо параметри кошика.' });
      return;
    }
    const invalid = invalidFields(details);
    setErrors(invalid);
    if (invalid.length) {
      // Name the fields: «Заповніть: …» when all are empty, «Перевірте поля: …» when some are filled incorrectly.
      const ordered = (Object.keys(labels) as Field[]).filter((name) => invalid.includes(name));
      const names = ordered.map((name) => labels[name]).join(', ');
      const empty = invalid.every((name) => !details[name].trim());
      setStatus({ tone: 'error', text: names ? `${empty ? 'Заповніть' : 'Перевірте поля'}: ${names}.` : 'Перевірте обов’язкові поля перед переходом до оплати.' });
      document.querySelector<HTMLInputElement>(`.delivery-content [name="${ordered[0] ?? invalid[0]}"]`)?.focus();
      return;
    }
    saveDetails(details);
    setStatus({ tone: 'success', text: 'Дані доставки збережено. Переходимо до оплати…' });
    router.push('/checkout/payment');
  };
  if (cartReady && cart && !cart.items.length) return <section className="section delivery-content container"><p className="checkout-review-missing">У кошику немає товарів. <Link href="/catalog">Перейдіть до каталогу</Link>.</p></section>;
  const courier = details.delivery === 'courier';
  const courierFee = cart?.courierFee ? `${cart.courierFee.toLocaleString('uk-UA')} грн` : '200 грн';
  const method = (value: 'branch' | 'courier', title: string, price: string) => <label className={`delivery-method${details.delivery === value ? ' is-selected' : ''}`}>
    <input type="radio" name="delivery" value={value} checked={details.delivery === value} onChange={() => set('delivery', value)} /><span className="delivery-method-radio" />
    <img className="delivery-method-logo" src="/icons/nova-poshta.png" alt="Нова пошта" width={19} height={19} />
    <span className="delivery-method-copy"><strong>{title}</strong><small>Нова пошта · 1–3 робочі дні</small></span><strong>{price}</strong>
  </label>;
  return <section className="section delivery-content container">
    <div className="checkout-layout">
      <form className="checkout-form" noValidate onSubmit={submit}>
        <section className="checkout-card">
          <div className="checkout-card-heading"><span>01</span><div><small>Контактні дані</small><h2>Хто отримує замовлення?</h2></div></div>
          <div className="checkout-fields">
            {field('firstName', { autoComplete: 'given-name', required: true })}
            {field('lastName', { autoComplete: 'family-name', required: true })}
            <p className="checkout-field-hint checkout-fields-hint" id="name-hint">Ім’я та прізвище — як у документі, для отримання на пошті</p>
            <PhoneField name="phone" label={`${labels.phone} *`} value={details.phone} invalid={errors.includes('phone')} error={details.phone ? messages.phone! : 'Заповніть це поле'} onChange={(phone) => set('phone', phone)} />
            {field('email', { type: 'email', autoComplete: 'email', required: true })}
          </div>
        </section>
        <section className="checkout-card">
          <div className="checkout-card-heading"><span>02</span><div><small>Спосіб отримання</small><h2>Як доставити меблі?</h2></div></div>
          {account && account.addresses.length > 0 && <div className="account-chips" role="group" aria-label="Збережені адреси">
            {account.addresses.map((address) => <button key={address.id} type="button" className={chosen === address.id ? 'is-active' : ''} aria-pressed={chosen === address.id} onClick={() => choose(address)}>{address.label}{address.isDefault && <b>основна</b>}</button>)}
          </div>}
          <div className="delivery-methods" role="radiogroup" aria-label="Спосіб доставки">
            {method('branch', 'Відділення', 'Безкоштовно')}
            {method('courier', 'Кур’єр за адресою', courierFee)}
          </div>
          <div className="checkout-panel">
            <div className="checkout-fields">
              <NovaPoshtaField name="city" label={`${labels.city} *`} placeholder="Почніть вводити місто" minChars={2} value={details.city} selected={!!details.cityRef}
                invalid={errors.includes('city')} error={messages.city!} search={searchCities}
                onType={(text) => update({ city: text, cityRef: '', branch: '', branchRef: '' }, 'city')}
                onSelect={(entry) => update({ city: entry.name, cityRef: entry.ref, branch: '', branchRef: '' }, 'city')} />
              {courier ? <>
                {field('street', { autoComplete: 'address-line1', required: true }, true)}
                {field('building', { required: true })}
                {field('apartment')}
              </> : <NovaPoshtaField name="branch" label={`${labels.branch} *`} placeholder={details.cityRef ? 'Номер або адреса відділення' : 'Спочатку оберіть місто'} minChars={0}
                disabled={!details.cityRef || !branchCheckReady} value={details.branch} selected={!!details.branchRef} invalid={errors.includes('branch')} error={messages.branch!} search={searchBranches}
                onType={(text) => update({ branch: text, branchRef: '' }, 'branch')}
                onSelect={(entry) => update({ branch: entry.name, branchRef: entry.ref }, 'branch')} />}
            </div>
            {courier
              ? <><div className="checkout-notice" role="note"><Icon name="circle-alert" /><div><strong>Доставка кур’єром до дверей — {courierFee}</strong>Додаємо до суми замовлення: тариф Нової пошти за вагою посилки. Доставка у відділення — безкоштовна.</div></div>
                {parcel && <ParcelNotice parcel={parcel} courier />}</>
              : cartReady && !branchCheckReady ? <p className="checkout-panel-hint"><Icon name="circle-alert" /> {packagingUnknown}</p>
                : parcel ? <ParcelNotice parcel={parcel} courier={false} /> : <p className="checkout-panel-hint"><Icon name="map-pin" /> Відділення та поштомати Нової пошти у вибраному місті.</p>}
          </div>
        </section>
        <section className="checkout-card checkout-card--note">
          <div className="checkout-card-heading"><span>03</span><div><small>За бажанням</small><h2>Коментар до замовлення</h2></div></div>
          <label className="checkout-field checkout-field--wide"><span className="sr-only">Коментар до замовлення</span><textarea name="note" rows={4} maxLength={1000} placeholder="Наприклад, бажаний час доставки" value={details.note} onChange={(event) => set('note', event.target.value)} /></label>
        </section>
        <div className="checkout-form-actions"><Link href="/cart">← Повернутися до кошика</Link><button className="button button-dark" type="submit">Продовжити до оплати <Icon name="arrow-right" /></button></div>
        <p className={`checkout-form-status${status ? ` is-${status.tone}` : ''}`} aria-live="polite">{status?.text}</p>
      </form>
      <CheckoutSummary eyebrow="ТВОЄ ЗАМОВЛЕННЯ" courier={courier}>
        <div className="checkout-summary-promise"><span><Icon name="map-pin" /></span><div><strong>{courier ? 'Кур’єрська доставка' : 'Відділення Нової пошти'}</strong><small>Орієнтовно 1–3 робочі дні</small></div></div>
        {parcel && (courier || branchCheckReady) && <ParcelNotice parcel={parcel} courier={courier} />}
        <p className="checkout-summary-note">Спосіб оплати буде обрано на наступному кроці.</p>
      </CheckoutSummary>
    </div>
  </section>;
}
