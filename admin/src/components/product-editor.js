import { escapeHtml, icon } from './ui.js';

const statuses = { draft: 'Чернетка', publish: 'Опубліковано' };

function categoryChoices(categories) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  return categories.map((category) => {
    const names = [category.name];
    const seen = new Set([category.id]);
    let parent = byId.get(category.parent);
    while (parent && !seen.has(parent.id)) {
      names.unshift(parent.name);
      seen.add(parent.id);
      parent = byId.get(parent.parent);
    }
    return { id: category.id, label: names.join(' / ') };
  }).sort((a, b) => a.label.localeCompare(b.label, 'uk'));
}

export function productEditor(selected, state) {
  const editor = state.productEditor;
  const saving = state.productSaving;
  let content;
  if (state.editorLoading) content = '<p class="product-sync-note" role="status">Завантаження актуальних даних…</p>';
  else if (!editor) content = `<p class="product-editor__error" role="alert">${escapeHtml(state.editorError || 'Не вдалося завантажити товар.')}</p><button class="button button--outline" data-action="reload-product-editor">Спробувати ще</button>`;
  else {
    const fields = editor.fields;
    const choices = { ...statuses };
    if (!choices[fields.status]) choices[fields.status] = { pending: 'Очікує перевірки', private: 'Приватний', future: 'Заплановано', trash: 'У кошику' }[fields.status] || fields.status;
    content = `<form id="product-edit-form" class="product-editor__form">
      <fieldset class="product-editor__fields" ${saving ? 'disabled' : ''}>
        <label class="form-field"><span>Назва товару</span><input name="name" data-edit-field="name" required maxlength="300" value="${escapeHtml(fields.name)}"></label>
        <div class="product-editor__row">
          <label class="form-field"><span>Артикул</span><input name="sku" data-edit-field="sku" maxlength="100" value="${escapeHtml(fields.sku)}"></label>
          <label class="form-field"><span>Статус</span><select name="status" data-edit-field="status">${Object.entries(choices).map(([value, label]) => `<option value="${escapeHtml(value)}" ${fields.status === value ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select></label>
        </div>
        <label class="form-field"><span>Адреса товару (slug)</span><input name="slug" data-edit-field="slug" required maxlength="300" value="${escapeHtml(fields.slug)}"><small>Зміна адреси впливає на посилання на товар.</small></label>
        <fieldset class="product-editor__categories"><legend>Категорії</legend><div>${categoryChoices(editor.categories || []).map((category) => `<label><input type="checkbox" data-edit-category="${category.id}" ${fields.categoryIds.includes(category.id) ? 'checked' : ''}><span>${escapeHtml(category.label)}</span></label>`).join('')}</div></fieldset>
        <label class="form-field"><span>Короткий опис</span><textarea name="shortDescription" data-edit-field="shortDescription" rows="4">${escapeHtml(fields.shortDescription)}</textarea></label>
        <label class="form-field"><span>Опис товару</span><textarea name="description" data-edit-field="description" rows="10">${escapeHtml(fields.description)}</textarea><small>HTML підтримується. Зберігайте наявні теги, щоб залишити форматування.</small></label>
      </fieldset>
      ${state.editorError ? `<div class="product-editor__error" role="alert">${escapeHtml(state.editorError)}${state.editorConflict || state.editorSourceSaved ? '<button type="button" class="button button--outline" data-action="reload-product-editor">Оновити форму</button>' : ''}</div>` : ''}
      <div class="product-editor__actions"><button type="button" class="button button--outline" data-action="cancel-product-edit" ${saving ? 'disabled' : ''}>Скасувати</button><button type="submit" class="button button--dark" ${saving || state.editorSourceSaved ? 'disabled' : ''}>${saving ? 'Збереження…' : 'Зберегти зміни'}</button></div>
      <p class="product-sync-note">Зміни зберігаються у WooCommerce.</p>
    </form>`;
  }
  return `<div class="drawer-overlay" data-action="close-detail"></div><aside class="detail-drawer product-editor" role="dialog" aria-modal="true" aria-labelledby="product-editor-title">
    <div class="detail-drawer__header"><span class="eyebrow">КАРТКА ТОВАРУ</span><button class="icon-button" data-action="close-detail" aria-label="Закрити" ${saving ? 'disabled' : ''}>${icon('close')}</button></div>
    <h2 id="product-editor-title">Редагувати товар</h2><p class="detail-drawer__sub">${escapeHtml(selected.name)}</p>${content}</aside>`;
}
