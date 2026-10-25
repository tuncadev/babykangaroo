/** Reveal cards in groups of six. Filtering and ordering are owned by the collection. */
export class CampaignPagination {
  constructor(root, pageSize = 6) {
    this.pageSize = pageSize;
    this.limit = pageSize;
    this.items = [];
    this.root = root.querySelector('[data-cp-pagination]');
    this.button = this.root.querySelector('[data-cp-load-more]');
    this.status = this.root.querySelector('[data-cp-page-status]');
    this.button.addEventListener('click', () => {
      const next = this.items[this.limit];
      this.limit += this.pageSize;
      this.render();
      if (this.button.hidden) next?.querySelector('[data-cp-product-link]')?.focus({ preventScroll: true });
    });
  }
  setItems(items, reset = true) {
    this.items = items;
    if (reset) this.limit = this.pageSize;
    this.render();
  }
  render() {
    this.items.forEach((card, index) => { card.hidden = index >= this.limit; });
    const shown = Math.min(this.limit, this.items.length), remaining = this.items.length - shown;
    this.root.hidden = !this.items.length;
    this.button.hidden = !remaining;
    this.status.textContent = `Показано ${shown} із ${this.items.length}`;
    this.button.replaceChildren(document.createTextNode(`Показати ще (${Math.min(this.pageSize, remaining)})`));
  }
}
