'use client';
import { useCallback, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Icon from '@/components/storefront/Icon';
import NovaPoshtaField from '@/components/checkout/NovaPoshtaField';
import PhoneField from '@/components/checkout/PhoneField';
import { CYRILLIC_NAME } from '@/lib/checkout-types';
import { searchBranches, searchCities } from '@/lib/nova-poshta';
import { addressLine, emptyAddress, invalidAddressFields, type AccountAddress, type AddressField } from '@/lib/account-types';
import { useToast } from './OrderActions';

const cyrillic = 'Нова пошта приймає лише ім’я кирилицею. Введіть його українською.';
const messages: Partial<Record<AddressField, string>> = { firstName: cyrillic, lastName: cyrillic, phone: 'Перевірте номер телефону: код країни та всі цифри', city: 'Оберіть місто зі списку', branch: 'Оберіть відділення або поштомат зі списку' };

/** html/src/components/account/addresses.ejs: saved Nova Poshta addresses with the checkout's own pickers. */
export default function AddressBook({ initial }: { initial: AccountAddress[] }) {
  const [addresses, setAddresses] = useState(initial);
  const [draft, setDraft] = useState<AccountAddress>(emptyAddress);
  const [errors, setErrors] = useState<AddressField[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const [toast, show] = useToast();
  const cityRef = draft.cityRef;
  const branches = useCallback((query: string, page: number) => searchBranches(cityRef, query, page), [cityRef]);

  async function send(body: Record<string, unknown>, done: string) {
    setBusy(true);
    try {
      const response = await fetch('/api/account/addresses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Не вдалося зберегти адресу.');
      setAddresses(data.addresses);
      show(done);
      return true;
    } catch (error) {
      show(error instanceof Error ? error.message : 'Не вдалося зберегти адресу.');
      return false;
    } finally {
      setBusy(false);
    }
  }
  const open = (address: AccountAddress | null) => {
    setDraft(address ?? { ...emptyAddress, isDefault: !addresses.length });
    setErrors([]); setStatus('');
    dialog.current?.showModal();
  };
  const update = (patch: Partial<AccountAddress>, field?: AddressField) => { setDraft((current) => ({ ...current, ...patch })); if (field) setErrors((current) => current.filter((item) => item !== field)); };
  const set = (field: AddressField, value: string) => {
    update({ [field]: value }, field);
    if ((field === 'firstName' || field === 'lastName') && value.trim() && !CYRILLIC_NAME.test(value.trim())) setErrors((current) => [...current, field]);
  };
  async function submit(event: FormEvent) {
    event.preventDefault();
    const invalid = invalidAddressFields(draft);
    setErrors(invalid);
    if (invalid.length) {
      setStatus('Перевірте обов’язкові поля.');
      dialog.current?.querySelector<HTMLInputElement>(`[name="${invalid[0]}"]`)?.focus();
      return;
    }
    if (await send({ action: 'save', address: { ...draft, label: draft.label.trim() || 'Адреса' } }, 'Адресу збережено')) dialog.current?.close();
  }

  const field = (name: AddressField, label: string, props: Record<string, string | boolean> = {}, wide = false): ReactNode => {
    const invalid = errors.includes(name);
    return <label className={`checkout-field${wide ? ' checkout-field--wide' : ''}${invalid ? ' has-error' : ''}`}>
      <span>{label}</span>
      <input name={name} value={draft[name]} onChange={(event) => set(name, event.target.value)} aria-invalid={invalid} {...props} />
      <small data-field-error>{invalid ? (draft[name].trim() && messages[name]) || 'Заповніть це поле' : ''}</small>
    </label>;
  };
  const courier = draft.delivery === 'courier';
  const method = (value: 'branch' | 'courier', icon: string, title: string, red = false) => <label className={`delivery-method${draft.delivery === value ? ' is-selected' : ''}`}>
    <input type="radio" name="delivery" value={value} checked={draft.delivery === value} onChange={() => update({ delivery: value })} /><span className="delivery-method-radio" />
    <span className={`delivery-method-icon${red ? ' delivery-method-icon--red' : ''}`}><Icon name={icon} /></span>
    <span className="delivery-method-copy"><strong>{title}</strong><small>Нова пошта</small></span>
  </label>;

  return <div className="account-addresses">
    <div className="account-address-grid">
      {addresses.map((address) => {
        const isCourier = address.delivery === 'courier';
        return <article key={address.id} className={`address-card${address.isDefault ? ' is-default' : ''}`}>
          <header>
            <span className={`address-icon${isCourier ? ' address-icon--red' : ''}`}><Icon name={isCourier ? 'house' : 'store'} /></span>
            <div><h3>{address.label}</h3><small>{isCourier ? 'Кур’єр Нової пошти' : 'Відділення Нової пошти'}</small></div>
            <span className="address-default-badge"><Icon name="star" /> Основна</span>
          </header>
          <dl>
            <div><dt>Отримувач</dt><dd>{address.firstName} {address.lastName}, {address.phone}</dd></div>
            <div><dt>Адреса</dt><dd>{address.city}, {addressLine(address)}</dd></div>
          </dl>
          <footer>
            <button type="button" className="order-action" onClick={() => open(address)} disabled={busy}><Icon name="pencil" /> Змінити</button>
            <button type="button" className="order-action" data-address-default onClick={() => send({ action: 'default', id: address.id }, 'Основну адресу змінено')} disabled={busy}>Зробити основною</button>
            <button type="button" className="address-delete" aria-label={`Видалити адресу ${address.label}`} disabled={busy}
              onClick={() => address.isDefault && addresses.length > 1 ? show('Спочатку оберіть іншу основну адресу') : send({ action: 'delete', id: address.id }, 'Адресу видалено')}><Icon name="trash" /></button>
          </footer>
        </article>;
      })}
      {addresses.length < 10 && <button className="address-add" type="button" onClick={() => open(null)}><span><Icon name="plus" /></span><strong>Додати адресу</strong><small>Відділення, поштомат або кур’єр</small></button>}
    </div>

    <dialog className="account-dialog" ref={dialog} aria-labelledby="address-dialog-title">
      <form className="account-dialog-form" noValidate onSubmit={submit}>
        <div className="account-dialog-head"><div><span className="eyebrow">АДРЕСА ДОСТАВКИ</span><h2 id="address-dialog-title">{draft.id ? 'Змінити адресу' : 'Нова адреса'}</h2></div><button className="dialog-close" type="button" onClick={() => dialog.current?.close()} aria-label="Закрити"><Icon name="x" /></button></div>
        <div className="delivery-methods" role="radiogroup" aria-label="Спосіб доставки">
          {method('branch', 'store', 'Відділення або поштомат')}
          {method('courier', 'truck', 'Кур’єр за адресою', true)}
        </div>
        <div className="checkout-fields">
          {field('label', 'Назва адреси', { placeholder: 'Наприклад, Дім або Бабуся', maxLength: '40' }, true)}
          {field('firstName', 'Ім’я *', { autoComplete: 'given-name', placeholder: 'Олена', required: true })}
          {field('lastName', 'Прізвище *', { autoComplete: 'family-name', placeholder: 'Коваль', required: true })}
          <PhoneField name="phone" label="Телефон *" value={draft.phone} invalid={errors.includes('phone')} error={draft.phone ? messages.phone! : 'Заповніть це поле'} onChange={(phone) => set('phone', phone)} />
          <NovaPoshtaField name="city" label="Місто *" placeholder="Почніть вводити назву, наприклад Київ" minChars={2} value={draft.city} selected={!!draft.cityRef}
            invalid={errors.includes('city')} error={messages.city!} search={searchCities}
            onType={(text) => update({ city: text, cityRef: '', branch: '', branchRef: '' }, 'city')}
            onSelect={(entry) => update({ city: entry.name, cityRef: entry.ref, branch: '', branchRef: '' }, 'city')} />
          {courier ? <>
            {field('street', 'Вулиця *', { autoComplete: 'address-line1', placeholder: 'Назва вулиці', required: true }, true)}
            {field('building', 'Будинок *', { placeholder: '12А', required: true })}
            {field('apartment', 'Квартира', { placeholder: '24' })}
          </> : <NovaPoshtaField name="branch" label="Відділення або поштомат *" placeholder={draft.cityRef ? 'Номер або адреса відділення' : 'Спочатку оберіть місто'} minChars={0}
            disabled={!draft.cityRef} value={draft.branch} selected={!!draft.branchRef} invalid={errors.includes('branch')} error={messages.branch!} search={branches}
            onType={(text) => update({ branch: text, branchRef: '' }, 'branch')}
            onSelect={(entry) => update({ branch: entry.name, branchRef: entry.ref }, 'branch')} />}
          <label className="account-check checkout-field--wide"><input type="checkbox" checked={draft.isDefault} disabled={!addresses.length || (!!draft.id && addresses.find((item) => item.id === draft.id)?.isDefault)} onChange={(event) => update({ isDefault: event.target.checked })} /><span></span>Зробити основною адресою</label>
        </div>
        {status && <p className="checkout-form-status is-error" role="status">{status}</p>}
        <div className="account-dialog-actions"><button className="button button-outline" type="button" onClick={() => dialog.current?.close()}>Скасувати</button><button className="button button-dark" type="submit" disabled={busy}>Зберегти адресу <Icon name="check" /></button></div>
      </form>
    </dialog>
    {toast}
  </div>;
}
