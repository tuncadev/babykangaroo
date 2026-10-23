import 'server-only';
import QRCode from 'qrcode';
import type { BankAccount } from './checkout-types';

/**
 * National Bank of Ukraine credit-transfer QR (format 002), read by Ukrainian banking apps and phone cameras:
 * Windows-1251 text, CR LF after every line, Base64URL behind https://bank.gov.ua/qr/ (same as maruderm).
 */
const NBU_QR_PREFIX = 'https://bank.gov.ua/qr/';
const RECIPIENT_MAX_CHARS = 70;
const PURPOSE_MAX_CHARS = 140;

const WIN1251_BYTES: Map<string, number> = (() => {
  const decoder = new TextDecoder('windows-1251');
  const map = new Map<string, number>();
  for (let byte = 0x80; byte <= 0xff; byte++) map.set(decoder.decode(Uint8Array.of(byte)), byte);
  return map;
})();

function encodeWin1251(text: string): Buffer {
  return Buffer.from(Array.from(text, (char) => {
    const code = char.charCodeAt(0);
    return code < 0x80 ? code : WIN1251_BYTES.get(char) ?? 0x3f;
  }));
}

export const paymentPurpose = (orderNumber: string) => `Оплата замовлення №${orderNumber}`;

/** Payment link for one account; amount in hryvnias ("14510", "14510.50"). */
export function nbuPaymentUrl(account: BankAccount, amount: number, orderNumber: string): string {
  const sum = amount > 0 ? (Number.isInteger(amount) ? String(amount) : amount.toFixed(2)) : '';
  const lines = ['BCD', '002', '2', 'UCT', '', account.recipient.slice(0, RECIPIENT_MAX_CHARS), account.iban.replace(/\s+/g, ''),
    sum ? `UAH${sum}` : '', account.taxId, '', '', paymentPurpose(orderNumber).slice(0, PURPOSE_MAX_CHARS)];
  return NBU_QR_PREFIX + encodeWin1251(lines.map((line) => `${line}\r\n`).join('')).toString('base64url');
}

export async function paymentQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 1 });
}
