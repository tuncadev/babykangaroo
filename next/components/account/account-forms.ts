// Form helpers shared by the account pages: the same checks and messages as the approved html/ reference.
export type FieldErrors = Record<string, string>;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Required, email, minimum-length and repeat-password checks; returns one message per failing field. */
export function validateForm(form: HTMLFormElement): FieldErrors {
  const errors: FieldErrors = {};
  form.querySelectorAll<HTMLInputElement>('input[required], input[data-password-repeat]').forEach((input) => {
    const value = input.value.trim();
    let message = '';
    if (input.type === 'checkbox') {
      if (!input.checked) message = 'Потрібна ваша згода';
    } else if (!value && input.required) message = 'Заповніть це поле';
    else if (input.type === 'email' && !emailPattern.test(value)) message = 'Перевірте email';
    else if (input.minLength > 0 && value.length < input.minLength) message = `Щонайменше ${input.minLength} символів`;
    else if (input.dataset.passwordRepeat !== undefined) {
      const next = form.querySelector<HTMLInputElement>('[data-password-meter]');
      if (next && input.value !== next.value) message = 'Паролі не збігаються';
    }
    if (message) errors[input.name] = message;
  });
  const first = Object.keys(errors)[0];
  if (first) form.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
  return errors;
}

export const passwordLabels = ['Щонайменше 8 символів', 'Слабкий пароль', 'Непоганий пароль', 'Надійний пароль'];

export function passwordScore(value: string) {
  return value.length < 8 ? 0 : 1 + Number(/\d/.test(value) && /[a-zа-яї]/i.test(value)) + Number(value.length >= 12 || /[^\w\s]/.test(value));
}

/** POST to the storefront's account API; throws the Ukrainian message WordPress or the route returned. */
export async function postAccount<T = Record<string, unknown>>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch(`/api/account/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Не вдалося виконати запит. Спробуйте ще раз.');
  return data as T;
}
