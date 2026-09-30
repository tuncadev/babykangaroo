import 'vite/modulepreload-polyfill';
import '../css/admin.css';

// Add settings-screen controllers here as admin interactions are introduced.

document.addEventListener('click', (event) => {
  const button = event.target.closest('.bk-select-image');
  if (!button || !window.wp?.media) return;
  const input = button.parentElement.querySelector('.bk-image-url');
  const picker = wp.media({ title: 'Зображення для головної сторінки', button: { text: 'Обрати' }, library: { type: 'image' }, multiple: false });
  picker.on('select', () => { input.value = picker.state().get('selection').first().toJSON().url; });
  picker.open();
});
