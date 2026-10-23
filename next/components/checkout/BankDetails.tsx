import type { BankAccount } from '@/lib/checkout-types';
import { nbuPaymentUrl, paymentPurpose, paymentQrSvg } from '@/lib/payment-qr';
import CopyValue from './CopyValue';
const iban = (value: string) => value.replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();

/**
 * Full bank details of one account with the payment purpose (bank-transfer result page, the account's order page
 * and /rekvizyty, which adds copy buttons).
 */
export function BankAccountDetails({ account, orderNumber, copy = false }: { account: BankAccount; orderNumber: string | null; copy?: boolean }) {
  const rows: [string, string, string][] = [
    ['Отримувач', account.recipient, account.recipient],
    ['Код ЄДРПОУ / РНОКПП', account.taxId, account.taxId],
    ['IBAN', iban(account.iban), account.iban.replace(/\s+/g, '')],
    ['Банк', account.bank, account.bank],
    ['МФО', account.mfo, account.mfo],
    ['Призначення платежу', paymentPurpose(orderNumber), paymentPurpose(orderNumber)],
  ];
  return <dl className={copy ? 'bank-details bank-details--copy' : 'bank-details'}>
    {rows.filter(([, shown]) => shown).map(([label, shown, value]) => <div key={label}>
      <dt>{label}</dt><dd>{shown}{copy ? <CopyValue label={label} value={value} /> : null}</dd>
    </div>)}
  </dl>;
}

/**
 * NBU payment QR: scanned by the phone camera or a banking app, it fills in the details, amount (hryvnias) and purpose.
 * Without an amount (a /rekvizyty link with no order) the payer enters the sum.
 */
export async function BankPaymentQr({ account, amount, orderNumber }: { account: BankAccount; amount: number; orderNumber: string | null }) {
  const url = nbuPaymentUrl(account, amount, orderNumber);
  const svg = await paymentQrSvg(url);
  return <figure className="bank-payment-qr">
    <div className="bank-payment-qr-code" role="img" aria-label="QR-код для оплати" dangerouslySetInnerHTML={{ __html: svg }} />
    <figcaption>
      <strong>Оплата за QR-кодом</strong>
      <span>{amount > 0 ? 'Відскануйте камерою телефона або в застосунку свого банку — реквізити, сума та призначення платежу заповняться автоматично.'
        : 'Відскануйте камерою телефона або в застосунку свого банку — реквізити заповняться автоматично, суму введіть вручну.'}</span>
      <a className="text-link" href={url} target="_blank" rel="noopener noreferrer">Відкрити в застосунку банку</a>
    </figcaption>
  </figure>;
}
