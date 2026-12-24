export type CartItem = {
  key: string; id: number; name: string; quantity: number; image: string;
  /** Storefront product page (`/product/<slug>`), or '' when WordPress gave no product link. */
  href: string;
  variation: { attribute: string; value: string }[];
  /** Add-ons and other per-line details from WooCommerce (e.g. «Додатково: Подушка (+455 ₴)»). */
  details: { key: string; value: string }[];
  minimum: number; maximum: number; multiple: number; editable: boolean;
  unitPrice: string; lineTotal: string; currency: string; minorUnit: number;
};
export type Cart = {
  items: CartItem[]; itemCount: number;
  total: string; subtotal: string; discount: string; shipping: string | null; tax: string;
  currency: string; minorUnit: number; needsShipping: boolean;
  /** The cart as one Nova Poshta shipment (babykangaroo-packaging): kg in total, heaviest box, fits a parcel locker. */
  parcel: CartParcel | null;
  /** Missing on older Woo releases; defaults off for coordinated rollout. */
  packedBranchCheckout: boolean;
  /** Door-delivery fee in whole hryvnias (Nova Poshta tariff by the parcel's weight), added to the order for the courier. */
  courierFee: number;
};
export type CartParcel = { weight: number; place: number; boxes: number; locker: boolean; complete: boolean; branchCheckReady: boolean };
export type CartAction = { action: 'add'; id: number; quantity: number; variation: { attribute: string; value: string }[]; addons?: string[]; source?: Record<string, string> }
  | { action: 'update'; key: string; quantity: number }
  | { action: 'remove'; key: string }
  | { action: 'clear' };
export type ProductStockStatus = 'instock' | 'outofstock' | 'onbackorder';
export type ProductOptions = {
  id: number; currency: string;
  attributes: { key: string; name: string; label: string; options: { value: string; label: string }[] }[];
  variations: { id: number; attributes: Record<string,string>; price: number | null; purchasable: boolean; minQuantity: number; maxQuantity: number; image: string; gallery?: string[];
    stockStatus?: ProductStockStatus | null;
    /** Optional paid add-ons offered for this variation; prices are re-checked by WooCommerce. */
    addons?: { id: string; label: string; price: number }[] }[];
};
export function currency(value: string, code: string, minor: number) {
  return new Intl.NumberFormat('uk-UA', { style: 'currency', currency: code }).format(Number(value) / 10 ** minor);
}
export function plain(value: string) {
  return value.replace(/<[^>]*>/g, '').replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (_, entity: string) => {
    if (entity[0] === '#') { const point = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1)); return point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : ''; }
    return ({ amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ' } as Record<string,string>)[entity.toLowerCase()] ?? '';
  });
}
