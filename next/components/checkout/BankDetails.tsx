import type { BankAccount } from '@/lib/checkout-types';
import { nbuPaymentUrl, paymentPurpose, paymentQrSvg } from '@/lib/payment-qr';
const iban = (value: string) => value.replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();

/** Full bank details of one account with the payment purpose (bank-transfer result page and the account's order page). */
export function BankAccountDetails({ account, orderNumber }: { account: BankAccount; orderNumber: string }) {
  return <dl className="bank-details">
    {account.recipient ? <div><dt>Отримувач</dt><dd>{account.recipient}</dd></div> : null}
    {account.taxId ? <div><dt>Код ЄДРПОУ / РНОКПП</dt><dd>{account.taxId}</dd></div> : null}
    <div><dt>IBAN</dt><dd>{iban(account.iban)}</dd></div>
    {account.bank ? <div><dt>Банк</dt><dd>{account.bank}</dd></div> : null}
    {account.mfo ? <div><dt>МФО</dt><dd>{account.mfo}</dd></div> : null}
    <div><dt>Призначення платежу</dt><dd>{paymentPurpose(orderNumber)}</dd></div>
  </dl>;
}

/** NBU payment QR: scanned by the phone camera or a banking app, it fills in the details, amount (hryvnias) and purpose. */
export async function BankPaymentQr({ account, amount, orderNumber }: { account: BankAccount; amount: number; orderNumber: string }) {
  const url = nbuPaymentUrl(account, amount, orderNumber);
  const svg = await paymentQrSvg(url);
  return <figure className="bank-payment-qr">
    <div className="bank-payment-qr-code" role="img" aria-label="QR-код для оплати" dangerouslySetInnerHTML={{ __html: svg }} />
    <figcaption>
      <strong>Оплата за QR-кодом</strong>
      <span>Відскануйте камерою телефона або в застосунку свого банку — реквізити, сума та призначення платежу заповняться автоматично.</span>
      <a className="text-link" href={url} target="_blank" rel="noopener noreferrer">Відкрити в застосунку банку</a>
    </figcaption>
  </figure>;
}
