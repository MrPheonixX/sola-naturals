import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { AdminSettingsTab } from '../pages/admin/AdminSettingsTab';
import { LoginPage } from '../pages/auth/LoginPage';
import { AccountPage } from '../pages/customer/AccountPage';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const mockAuthState = {
  user: null as { id: string; email: string } | null,
  session: null,
  profile: null,
  adminRole: null as 'OWNER' | 'ADMIN' | null,
  mfaRequired: false,
  loading: false,
  authError: null,
  refreshAuthData: vi.fn().mockResolvedValue(undefined),
  signOut: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

vi.mock('../contexts/StoreSettingsContext', () => ({
  useStoreSettings: () => ({
    settings: {
      id: 'default',
      store_name: 'Sola Naturals',
      logo_url: '',
      description: 'متجر إماراتي',
      public_contact_information: {},
      currency: 'AED',
      enabled_payment_methods: [],
      public_content: {},
      updated_at: '',
    },
    loading: false,
    connectionError: null,
    refreshSettings: vi.fn().mockResolvedValue(undefined),
  }),
}));

const mockSignInWithPassword = vi.fn();
const mockGetAal = vi.fn();
const mockListFactors = vi.fn();
const mockChallengeAndVerify = vi.fn();
const mockInvokeEdge = vi.fn();

const mockOrdersData = [
  {
    id: 'ord-1',
    order_number: 'SN-20261215-1001',
    idempotency_key: 'idem-1',
    customer_id: 'cust-1',
    customer_name: 'فاطمة الشامسي',
    customer_email: 'fatima@example.ae',
    customer_phone: '+971501234567',
    emirate: 'Dubai',
    city: 'دبي',
    area: 'جميرا',
    street: 'الوصل',
    building: '10',
    unit_number: '2',
    delivery_instructions: '',
    payment_method: 'bank_transfer',
    payment_status: 'AWAITING_VERIFICATION',
    payment_reference: null,
    transfer_proof_path: null,
    subtotal: 120,
    shipping_fee: 20,
    total: 140,
    currency: 'AED',
    status: 'Awaiting Payment Verification',
    admin_notes: '',
    created_at: '2026-12-15T10:00:00Z',
    updated_at: '2026-12-15T10:00:00Z',
    order_items: [],
    order_status_history: [],
  },
];

vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
      mfa: {
        getAuthenticatorAssuranceLevel: mockGetAal,
        listFactors: mockListFactors,
        challengeAndVerify: mockChallengeAndVerify,
      },
    },
    rpc: vi.fn().mockImplementation((fnName: string) => {
      if (fnName === 'get_active_payment_methods') {
        return Promise.resolve({
          data: [{ method_code: 'bank_transfer', method_name: 'التحويل البنكي الإماراتي', public_configuration: {} }],
          error: null,
        });
      }
      return Promise.resolve({ data: [], error: null });
    }),
    from: vi.fn().mockImplementation((table: string) => {
      if (table === 'orders') {
        return {
          select: () => ({
            eq: () => ({
              order: () => Promise.resolve({ data: mockOrdersData, error: null }),
            }),
          }),
        };
      }
      if (table === 'customer_addresses') {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                order: () => Promise.resolve({ data: [], error: null }),
              }),
            }),
          }),
        };
      }
      if (table === 'store_private_settings') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () => Promise.resolve({ data: null, error: null }),
            }),
          }),
        };
      }
      return {
        select: () => Promise.resolve({ data: [], error: null }),
      };
    }),
  }),
  invokeEdgeFunction: (...args: unknown[]) => mockInvokeEdge(...args),
  getProductImageUrl: vi.fn(),
}));

describe('Security hardening & new functionality', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.user = null;
    mockAuthState.adminRole = null;
    mockAuthState.mfaRequired = false;
  });

  it('requires MFA AAL2 verification on LoginPage when TOTP factor is enrolled', async () => {
    mockSignInWithPassword.mockResolvedValue({ data: { user: { id: 'adm-1' } }, error: null });
    mockGetAal.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null });
    mockListFactors.mockResolvedValue({
      data: { totp: [{ id: 'factor-1', status: 'verified' }] },
      error: null,
    });
    mockChallengeAndVerify.mockResolvedValue({ data: {}, error: null });

    const { container } = render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const emailInput = container.querySelector('input[type="email"]')!;
    const passInput = container.querySelector('input[type="password"]')!;
    fireEvent.change(emailInput, { target: { value: 'owner@sola.ae' } });
    fireEvent.change(passInput, { target: { value: 'StrongPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الدخول' }));

    await waitFor(() => {
      expect(screen.getByText('التحقق الثنائي (MFA)')).toBeInTheDocument();
    });
    expect(mockNavigate).not.toHaveBeenCalled();

    const codeInput = screen.getByPlaceholderText('123456');
    fireEvent.change(codeInput, { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: 'تأكيد الدخول' }));

    await waitFor(() => {
      expect(mockChallengeAndVerify).toHaveBeenCalledWith({
        factorId: 'factor-1',
        code: '654321',
      });
    });
    expect(mockNavigate).toHaveBeenCalledWith('/account', { replace: true });
  });

  it('blocks AdminDashboardPage when mfaRequired is true (AAL1 session)', () => {
    mockAuthState.user = { id: 'adm-1', email: 'owner@sola.ae' };
    mockAuthState.adminRole = 'OWNER';
    mockAuthState.mfaRequired = true;

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminDashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('التحقق الثنائي (MFA AAL2) مطلوب')).toBeInTheDocument();
    expect(screen.queryByText('لوحة إدارة Sola Naturals')).not.toBeInTheDocument();
  });

  it('allows customers to upload payment receipts for eligible bank_transfer orders on AccountPage', async () => {
    mockAuthState.user = { id: 'cust-1', email: 'fatima@example.ae' };
    mockListFactors.mockResolvedValue({ data: { totp: [] }, error: null });

    render(
      <MemoryRouter initialEntries={['/account']}>
        <AccountPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('SN-20261215-1001')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'طلباتي' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'عرض التفاصيل' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'عرض التفاصيل' }));

    expect(screen.getByText('رفع إيصال التحويل البنكي')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'رفع وإرسال الإيصال' })).toBeInTheDocument();
  });

  it('restricts store_private_settings management strictly to OWNER in AdminSettingsTab', async () => {
    const { rerender } = render(<AdminSettingsTab role="ADMIN" />);
    expect(screen.getByText('صلاحية المالك مطلوبة')).toBeInTheDocument();
    expect(screen.queryByText('الإعدادات التشغيلية الخاصة (OWNER فقط)')).not.toBeInTheDocument();

    rerender(<AdminSettingsTab role="OWNER" />);
    await waitFor(() => {
      expect(screen.getByText('الإعدادات التشغيلية الخاصة (OWNER فقط)')).toBeInTheDocument();
    });
  });
});
