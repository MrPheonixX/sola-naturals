import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { CartProvider, useCart } from '../contexts/CartContext';

const wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <CartProvider>{children}</CartProvider>
);

describe('Shopping Cart state and stock validation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('adds items, caps quantity to maxStock, and computes AED subtotal', () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    act(() => {
      result.current.addItem(
        {
          productId: 'p1',
          slug: 'natural-soap',
          name: 'صابون طبيعي',
          price: 45,
          maxStock: 3,
          imageUrl: null,
        },
        2,
      );
    });

    expect(result.current.totalItems).toBe(2);
    expect(result.current.subtotal).toBe(90);

    act(() => {
      result.current.updateQuantity('p1', 10);
    });

    expect(result.current.items[0].quantity).toBe(3);
    expect(result.current.subtotal).toBe(135);

    act(() => {
      result.current.updateQuantity('p1', 0);
    });

    expect(result.current.items).toHaveLength(0);
    expect(result.current.subtotal).toBe(0);
  });
});
