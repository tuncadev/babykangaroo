'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="section container"><h1>Не вдалося завантажити сторінку</h1><p>Спробуйте ще раз трохи пізніше.</p><button className="button button-dark" onClick={reset}>Спробувати ще раз</button></main>;
}
