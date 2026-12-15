import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { CartItem } from '../types/database';

const CART_STORAGE_KEY = 'sola_naturals_cart_v1';

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  subtotal: number;
  addItem: (item: Omit<CartItem, 'quantity'>, quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

function loadInitialCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is CartItem =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof entry.productId === 'string' &&
        typeof entry.quantity === 'number' &&
        entry.quantity > 0 &&
        typeof entry.price === 'number' &&
        entry.price >= 0,
    );
  } catch {
    return [];
  }
}

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>(loadInitialCart);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  const addItem = useCallback((item: Omit<CartItem, 'quantity'>, quantity = 1) => {
    const safeQty = Math.max(1, Math.floor(quantity));
    setItems((prev) => {
      const idx = prev.findIndex((x) => x.productId === item.productId);
      if (idx === -1) {
        const capped = Math.min(safeQty, Math.max(1, item.maxStock));
        return [...prev, { ...item, quantity: capped }];
      }
      const next = [...prev];
      const current = next[idx];
      const nextQty = Math.min(current.quantity + safeQty, Math.max(1, item.maxStock));
      next[idx] = { ...item, quantity: nextQty };
      return next;
    });
  }, []);

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    const safeQty = Math.floor(quantity);
    if (safeQty <= 0) {
      setItems((prev) => prev.filter((x) => x.productId !== productId));
      return;
    }
    setItems((prev) =>
      prev.map((x) =>
        x.productId === productId
          ? { ...x, quantity: Math.min(safeQty, Math.max(1, x.maxStock)) }
          : x,
      ),
    );
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => prev.filter((x) => x.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const totalItems = useMemo(() => items.reduce((sum, x) => sum + x.quantity, 0), [items]);
  const subtotal = useMemo(
    () => Number(items.reduce((sum, x) => sum + x.price * x.quantity, 0).toFixed(2)),
    [items],
  );

  return (
    <CartContext.Provider
      value={{
        items,
        totalItems,
        subtotal,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
