'use client';
import { useEffect, useRef } from 'react';
import { useCommerce } from './CommerceProvider';
import CartView from './CartView';
import Icon from '@/components/storefront/Icon';
export default function CartDrawer() {
  const { cartOpen, closeCart, cart } = useCommerce();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (cartOpen) dialog.current?.showModal(); else dialog.current?.close(); }, [cartOpen]);
  return <dialog ref={dialog} className="side-panel bk-cart-drawer" aria-labelledby="cart-title" onClose={() => closeCart()} onClick={(event) => { if (event.target === event.currentTarget) { const box = event.currentTarget.getBoundingClientRect(); if (event.clientX < box.left) closeCart(); } }}><div className="panel-heading"><h2 id="cart-title">Кошик {cart?.itemCount ? `(${cart.itemCount})` : ''}</h2><button className="dialog-close" onClick={() => closeCart()} aria-label="Закрити кошик"><Icon name="x" /></button></div><CartView compact /></dialog>;
}
