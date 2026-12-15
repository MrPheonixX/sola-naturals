import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CartProvider } from '../contexts/CartContext';
import { OrderConfirmationPage } from '../pages/shop/OrderConfirmationPage';
import { CheckoutPage } from '../pages/shop/CheckoutPage';

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    session: null,
    profile: null,
    adminRole: null,
    loading: false,
    authError: null,
    refreshAuthData: vi.fn(),
    signOut: vi.fn(),
  }),
}));

vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => ({
    rpc: vi.fn().mockImplementation((fnName: string) => {
      if (fnName === 'get_active_payment_methods') {
        return Promise.resolve({ data: [], error: null });
      }
      if (fnName === 'resolve_uae_shipping_fee') {
        return Promise.resolve({ data: [], error: null });
      }
      return Promise.resolve({ data: null, error: null });
    }),
  }),
  invokeEdgeFunction: vi.fn(),
  getProductImageUrl: vi.fn(),
}));

describe('Checkout safety & Order Confirmation', () => {
  beforeEach(() => {
    localStorage.setItem(
      'sola_naturals_cart_v1',
      JSON.stringify([
        {
          productId: '11111111-1111-1111-1111-111111111111',
          slug: 'olive-balm',
          name: 'مرهم الزيتون الطبيعي',
          price: 85,
          quantity: 1,
          maxStock: 5,
          imageUrl: null,
        },
      ]),
    );
  });

  it('blocks checkout when no payment method is active and when shipping rule is missing', async () => {
    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <CartProvider>
          <CheckoutPage />
        </CartProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('خيارات الدفع غير متاحة مؤقتاً')).toBeInTheDocument();
    });

    expect(screen.getByText('تسعيرة التوصيل غير مهيأة')).toBeInTheDocument();
    const submitBtn = screen.getByRole('button', { name: 'تأكيد وإرسال الطلب' });
    expect(submitBtn).toBeDisabled();
  });

  it('renders the required Arabic confirmation text and AED amounts on OrderConfirmationPage', () => {
    const sampleOrder = {
      order_number: 'SN-20261215-1001',
      subtotal: 85,
      shipping_fee: 20,
      total: 105,
      status: 'Pending Review',
      payment_method: 'cod',
      customer_name: 'أحمد المنصوري',
      customer_phone: '+971501234567',
      emirate: 'Dubai',
      city: 'دبي',
      area: 'جميرا',
      street: 'شارع الوصل',
      building: 'فيلا 12',
      unit_number: '12',
      items: [{ name: 'مرهم الزيتون الطبيعي', quantity: 1, unit_price: 85, line_total: 85 }],
    };

    render(
      <MemoryRouter
        initialEntries={[{ pathname: '/order-confirmation', state: { order: sampleOrder } }]}
      >
        <Routes>
          <Route path="/order-confirmation" element={<OrderConfirmationPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      screen.getByText(/سيتم مراجعة طلبك والتواصل معك خلال 24 إلى 48 ساعة/),
    ).toBeInTheDocument();
    expect(screen.getByText('105.00 AED')).toBeInTheDocument();
    expect(screen.getByText(/SN-20261215-1001/)).toBeInTheDocument();
  });
});
