/** Phone country codes for the checkout phone field (browser) and its validation (server). Ukraine is the default. */
export type PhoneCountry = { code: string; name: string; dial: string; digits: [number, number] };

const others: PhoneCountry[] = [
  { code: 'AT', name: 'Австрія', dial: '+43', digits: [7, 13] }, { code: 'BE', name: 'Бельгія', dial: '+32', digits: [8, 9] },
  { code: 'BG', name: 'Болгарія', dial: '+359', digits: [8, 9] }, { code: 'GB', name: 'Велика Британія', dial: '+44', digits: [9, 10] },
  { code: 'GE', name: 'Грузія', dial: '+995', digits: [9, 9] }, { code: 'DK', name: 'Данія', dial: '+45', digits: [8, 8] },
  { code: 'EE', name: 'Естонія', dial: '+372', digits: [7, 8] }, { code: 'IL', name: 'Ізраїль', dial: '+972', digits: [8, 9] },
  { code: 'IE', name: 'Ірландія', dial: '+353', digits: [7, 9] }, { code: 'ES', name: 'Іспанія', dial: '+34', digits: [9, 9] },
  { code: 'IT', name: 'Італія', dial: '+39', digits: [6, 11] }, { code: 'CA', name: 'Канада', dial: '+1', digits: [10, 10] },
  { code: 'LV', name: 'Латвія', dial: '+371', digits: [8, 8] }, { code: 'LT', name: 'Литва', dial: '+370', digits: [8, 8] },
  { code: 'MD', name: 'Молдова', dial: '+373', digits: [8, 8] }, { code: 'NL', name: 'Нідерланди', dial: '+31', digits: [9, 9] },
  { code: 'DE', name: 'Німеччина', dial: '+49', digits: [6, 13] }, { code: 'NO', name: 'Норвегія', dial: '+47', digits: [8, 8] },
  { code: 'PL', name: 'Польща', dial: '+48', digits: [9, 9] }, { code: 'PT', name: 'Португалія', dial: '+351', digits: [9, 9] },
  { code: 'RO', name: 'Румунія', dial: '+40', digits: [9, 9] }, { code: 'SK', name: 'Словаччина', dial: '+421', digits: [9, 9] },
  { code: 'US', name: 'США', dial: '+1', digits: [10, 10] }, { code: 'TR', name: 'Туреччина', dial: '+90', digits: [10, 10] },
  { code: 'HU', name: 'Угорщина', dial: '+36', digits: [8, 9] }, { code: 'FI', name: 'Фінляндія', dial: '+358', digits: [6, 11] },
  { code: 'FR', name: 'Франція', dial: '+33', digits: [9, 9] }, { code: 'CZ', name: 'Чехія', dial: '+420', digits: [9, 9] },
  { code: 'CH', name: 'Швейцарія', dial: '+41', digits: [9, 9] }, { code: 'SE', name: 'Швеція', dial: '+46', digits: [7, 10] },
];
export const UKRAINE: PhoneCountry = { code: 'UA', name: 'Україна', dial: '+380', digits: [9, 9] };
export const phoneCountries: PhoneCountry[] = [UKRAINE, ...others];

/** Splits a stored number ("+380 67 000 00 00") into its country and national digits; unknown numbers fall back to Ukraine. */
export function splitPhone(phone: string, preferred?: string): { country: PhoneCountry; national: string } {
  const value = phone.trim();
  if (value.startsWith('+')) {
    const digits = value.replace(/\D/g, '');
    const matches = phoneCountries.filter((country) => digits.startsWith(country.dial.slice(1))).sort((a, b) => b.dial.length - a.dial.length);
    const country = matches.find((item) => item.code === preferred && item.dial === matches[0]?.dial) ?? matches[0];
    if (country) return { country, national: digits.slice(country.dial.length - 1) };
  }
  return { country: UKRAINE, national: nationalDigits(value, UKRAINE) };
}

/** Keeps the national part only: drops a typed or pasted country code and a leading trunk 0 (067… → 67…). */
export function nationalDigits(input: string, country: PhoneCountry): string {
  let digits = input.replace(/\D/g, '');
  const dial = country.dial.slice(1);
  if (input.trim().startsWith('+') && digits.startsWith(dial)) digits = digits.slice(dial.length);
  else if (country.code === 'UA' && digits.startsWith('380') && digits.length > 9) digits = digits.slice(3);
  if (country.code !== 'IT') digits = digits.replace(/^0+/, ''); // Italian numbers keep their leading 0
  return digits.slice(0, country.digits[1]);
}

/** Readable national part: Ukraine as 67 000 00 00, others in groups of three. */
export function formatNational(digits: string, country: PhoneCountry): string {
  if (country.code === 'UA') return [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 7), digits.slice(7, 9)].filter(Boolean).join(' ');
  return digits.replace(/(\d{3})(?=\d)/g, '$1 ');
}

export function joinPhone(country: PhoneCountry, national: string): string {
  return national ? `${country.dial} ${formatNational(national, country)}` : '';
}

/** True when the number has a known country code and the right length for it. */
export function validPhone(phone: string): boolean {
  if (!/^\+[\d ]+$/.test(phone.trim())) return false;
  const { country, national } = splitPhone(phone);
  const total = phone.replace(/\D/g, '').length;
  return phone.trim().startsWith(country.dial) && total === country.dial.length - 1 + national.length
    && national.length >= country.digits[0] && national.length <= country.digits[1];
}
