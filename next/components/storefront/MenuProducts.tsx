import Link from 'next/link';
import type { Category, Product } from '@/lib/homepage-types';
import { productUrl } from '@/lib/product-url';

type Props = {
  category: Category; products: Product[]; onChoose: () => void;
  onProductHover?: (product: Product | null) => void;
  onProductFocus?: (product: Product | null) => void;
};
export default function MenuProducts({ category, products, onChoose, onProductHover, onProductFocus }: Props) {
  if (!products.length) return null;
  return <ul className="bk-menu__products" aria-label={`Товари: ${category.name}`}>
    {products.map((product) => <li key={product.id}><Link className="bk-menu__product" href={productUrl(product)} onClick={onChoose} onMouseEnter={() => onProductHover?.(product)} onMouseLeave={() => onProductHover?.(null)} onFocus={() => onProductFocus?.(product)} onBlur={() => onProductFocus?.(null)}>{product.name}</Link></li>)}
  </ul>;
}
