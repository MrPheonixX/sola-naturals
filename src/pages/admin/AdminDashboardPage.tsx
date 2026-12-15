import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  CreditCard,
  FolderTree,
  Package,
  Settings,
  Shield,
  ShoppingBag,
  Truck,
  Users,
} from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth } from '../../contexts/AuthContext';
import { ORDER_STATUS_BADGE_CLASSES, ORDER_STATUS_LABELS } from '../../lib/constants';
import { getSupabaseClient } from '../../lib/supabase';
import { formatAed, formatDubaiDateTime } from '../../lib/uae';
import type { Order } from '../../types/database';
import { AdminCategoriesTab } from './AdminCategoriesTab';
import { AdminCustomersTab } from './AdminCustomersTab';
import { AdminNotificationsTab } from './AdminNotificationsTab';
import { AdminOrdersTab } from './AdminOrdersTab';
import { AdminPaymentsTab } from './AdminPaymentsTab';
import { AdminProductsTab } from './AdminProductsTab';
import { AdminSettingsTab } from './AdminSettingsTab';
import { AdminShippingTab } from './AdminShippingTab';
import { AdminUsersTab } from './AdminUsersTab';

type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
  | 'orders'
  | 'customers'
  | 'payments'
  | 'shipping'
  | 'notifications'
  | 'admins'
  | 'settings';

export const AdminDashboardPage: React.FC = () => {
  const { user, adminRole, mfaRequired, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as AdminTab) || 'overview';
  const initialOrderId = searchParams.get('order');
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);

  const [orders, setOrders] = useState<Order[]>([]);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  useEffect(() => {
    const tabParam = searchParams.get('tab') as AdminTab | null;
    if (tabParam) setActiveTab(tabParam);
  }, [searchParams]);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login', { state: { from: '/admin' }, replace: true });
    }
  }, [authLoading, navigate, user]);

  const loadOverview = useCallback(async () => {
    if (!adminRole) return;
    setOverviewLoading(true);
    setOverviewError(null);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .order('created_at', { ascending: false });

    if (error) {
      setOverviewError('تعذر تحميل إحصائيات لوحة الإدارة من قاعدة البيانات.');
    } else {
      setOrders((data as Order[]) ?? []);
    }
    setOverviewLoading(false);
  }, [adminRole]);

  useEffect(() => {
    if (adminRole && !mfaRequired && activeTab === 'overview') {
      void loadOverview();
    }
  }, [activeTab, adminRole, loadOverview, mfaRequired]);

  const stats = useMemo(() => {
    const counts = {
      total: orders.length,
      pending: 0,
      confirmed: 0,
      preparing: 0,
      shipped: 0,
      delivered: 0,
      cancelled: 0,
      revenueAed: 0,
    };

    const productSales = new Map<string, { name: string; quantity: number; revenue: number }>();

    for (const o of orders) {
      if (o.status === 'Pending Review' || o.status === 'Awaiting Payment Verification') {
        counts.pending++;
      } else if (o.status === 'Confirmed') counts.confirmed++;
      else if (o.status === 'Preparing') counts.preparing++;
      else if (o.status === 'Shipped') counts.shipped++;
      else if (o.status === 'Delivered') counts.delivered++;
      else if (o.status === 'Cancelled') counts.cancelled++;

      if (o.status !== 'Cancelled') {
        counts.revenueAed += Number(o.total);
        for (const item of o.order_items ?? []) {
          const prev = productSales.get(item.product_name_snapshot) ?? {
            name: item.product_name_snapshot,
            quantity: 0,
            revenue: 0,
          };
          prev.quantity += item.quantity;
          prev.revenue += Number(item.line_total);
          productSales.set(item.product_name_snapshot, prev);
        }
      }
    }

    const bestSellers = Array.from(productSales.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    return { ...counts, bestSellers };
  }, [orders]);

  if (authLoading || !user) {
    return (
      <div className="sola-container py-16">
        <Spinner label="جارٍ التحقق من صلاحيات الإدارة..." />
      </div>
    );
  }

  if (!adminRole) {
    return (
      <div className="sola-container py-16">
        <PageMeta title="غير مصرح" />
        <div className="mx-auto max-w-lg space-y-4 text-center">
          <Alert tone="error" title="غير مصرح بالوصول">
            هذا الحساب لا يمتلك صلاحية الدخول إلى لوحة إدارة Sola Naturals.
          </Alert>
          <Link to="/" className="inline-block">
            <Button variant="outline">العودة إلى المتجر</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (mfaRequired) {
    return (
      <div className="sola-container py-16">
        <PageMeta title="مطلوب التحقق الثنائي" />
        <div className="mx-auto max-w-lg space-y-4 text-center">
          <Alert tone="warning" title="التحقق الثنائي (MFA AAL2) مطلوب">
            تم تفعيل المصادقة الثنائية لهذا الحساب الإداري. يجب إدخال رمز التحقق من تطبيق
            المصادقة لإتاحة الوصول إلى لوحة الإدارة.
          </Alert>
          <Link to="/login" state={{ from: '/admin' }} className="inline-block">
            <Button>إتمام التحقق الثنائي</Button>
          </Link>
        </div>
      </div>
    );
  }

  const selectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const navItems: Array<{ key: AdminTab; label: string; icon: React.ReactNode; ownerOnly?: boolean }> = [
    { key: 'overview', label: 'نظرة عامة', icon: <BarChart3 className="h-4 w-4" /> },
    { key: 'orders', label: 'الطلبات', icon: <ShoppingBag className="h-4 w-4" /> },
    { key: 'products', label: 'المنتجات', icon: <Package className="h-4 w-4" /> },
    { key: 'categories', label: 'الأقسام', icon: <FolderTree className="h-4 w-4" /> },
    { key: 'customers', label: 'العملاء والرسائل', icon: <Users className="h-4 w-4" /> },
    { key: 'payments', label: 'المدفوعات', icon: <CreditCard className="h-4 w-4" /> },
    { key: 'shipping', label: 'الشحن (الإمارات)', icon: <Truck className="h-4 w-4" /> },
    { key: 'notifications', label: 'إشعارات تيليغرام', icon: <Bell className="h-4 w-4" /> },
    { key: 'admins', label: 'المدراء', icon: <Shield className="h-4 w-4" />, ownerOnly: true },
    { key: 'settings', label: 'إعدادات المتجر', icon: <Settings className="h-4 w-4" />, ownerOnly: true },
  ];

  return (
    <div className="sola-container py-8">
      <PageMeta title="لوحة الإدارة" />

      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#E2D9C8] pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#232B24]">
            لوحة إدارة Sola Naturals
          </h1>
          <p className="mt-1 text-xs text-[#646D65]">
            الدور النشط: <strong className="text-[#2F3B31]">{adminRole}</strong> • العملة: AED •
            التوقيت: Asia/Dubai
          </p>
        </div>
        <Link to="/">
          <Button variant="outline" size="sm">
            عرض المتجر العام
          </Button>
        </Link>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <nav className="space-y-1 rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/60 p-3">
            {navItems
              .filter((item) => !item.ownerOnly || adminRole === 'OWNER')
              .map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => selectTab(item.key)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-medium transition cursor-pointer ${
                    activeTab === item.key
                      ? 'bg-[#2F3B31] text-[#FAF7F2]'
                      : 'text-[#232B24] hover:bg-[#EFE9DF]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
          </nav>
        </aside>

        <main className="lg:col-span-9 min-w-0">
          {activeTab === 'overview' && (
            <div className="space-y-8">
              {overviewError && <Alert tone="error">{overviewError}</Alert>}
              {overviewLoading ? (
                <Spinner />
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5">
                      <p className="text-xs text-[#646D65]">إجمالي الطلبات</p>
                      <p className="mt-2 text-2xl font-bold text-[#232B24]">{stats.total}</p>
                    </div>
                    <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5">
                      <p className="text-xs text-[#646D65]">الإيرادات المسجلة (غير الملغاة)</p>
                      <p className="mt-2 text-xl font-bold text-[#2F3B31]">
                        {formatAed(stats.revenueAed)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5">
                      <p className="text-xs text-[#646D65]">قيد المراجعة / التحقق</p>
                      <p className="mt-2 text-2xl font-bold text-[#A66E24]">{stats.pending}</p>
                    </div>
                    <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5">
                      <p className="text-xs text-[#646D65]">تم التوصيل</p>
                      <p className="mt-2 text-2xl font-bold text-[#2F6B48]">{stats.delivered}</p>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-4">
                    <div className="rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/50 p-4 text-xs">
                      <span className="text-[#646D65]">مؤكدة: </span>
                      <strong className="text-sm">{stats.confirmed}</strong>
                    </div>
                    <div className="rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/50 p-4 text-xs">
                      <span className="text-[#646D65]">قيد التجهيز: </span>
                      <strong className="text-sm">{stats.preparing}</strong>
                    </div>
                    <div className="rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/50 p-4 text-xs">
                      <span className="text-[#646D65]">تم الشحن: </span>
                      <strong className="text-sm">{stats.shipped}</strong>
                    </div>
                    <div className="rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/50 p-4 text-xs">
                      <span className="text-[#646D65]">ملغاة: </span>
                      <strong className="text-sm text-[#9B3B3B]">{stats.cancelled}</strong>
                    </div>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5">
                      <h2 className="mb-4 text-base font-bold text-[#232B24]">أحدث الطلبات</h2>
                      {orders.length === 0 ? (
                        <p className="text-sm text-[#646D65]">لا توجد طلبات مسجلة حتى الآن.</p>
                      ) : (
                        <div className="space-y-3">
                          {orders.slice(0, 6).map((ord) => (
                            <div
                              key={ord.id}
                              onClick={() => {
                                setSearchParams({ tab: 'orders', order: ord.id });
                                setActiveTab('orders');
                              }}
                              className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 p-3 text-xs hover:bg-[#EFE9DF]"
                            >
                              <div>
                                <p className="font-bold">{ord.order_number}</p>
                                <p className="text-[#646D65]">
                                  {ord.customer_name} • {formatDubaiDateTime(ord.created_at)}
                                </p>
                              </div>
                              <span
                                className={`rounded-full border px-2 py-0.5 ${
                                  ORDER_STATUS_BADGE_CLASSES[ord.status]
                                }`}
                              >
                                {ORDER_STATUS_LABELS[ord.status]}
                              </span>
                              <span className="font-bold text-[#2F3B31]">
                                {formatAed(ord.total)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5">
                      <h2 className="mb-4 text-base font-bold text-[#232B24]">
                        المنتجات الأكثر مبيعاً (بيانات فعلية)
                      </h2>
                      {stats.bestSellers.length === 0 ? (
                        <p className="text-sm text-[#646D65]">
                          ستظهر إحصائيات المبيعات هنا بمجرد استلام أول طلب غير ملغى.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {stats.bestSellers.map((item) => (
                            <div
                              key={item.name}
                              className="flex items-center justify-between rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 p-3 text-xs"
                            >
                              <span className="font-semibold text-[#232B24]">{item.name}</span>
                              <div className="text-left">
                                <span className="font-bold text-[#2F3B31]">
                                  {item.quantity} قطعة
                                </span>
                                <span className="mr-3 text-[#646D65]">
                                  ({formatAed(item.revenue)})
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'products' && <AdminProductsTab />}
          {activeTab === 'categories' && <AdminCategoriesTab />}
          {activeTab === 'orders' && <AdminOrdersTab initialOrderId={initialOrderId} />}
          {activeTab === 'customers' && <AdminCustomersTab />}
          {activeTab === 'payments' && <AdminPaymentsTab role={adminRole} />}
          {activeTab === 'shipping' && <AdminShippingTab role={adminRole} />}
          {activeTab === 'notifications' && <AdminNotificationsTab role={adminRole} />}
          {activeTab === 'admins' && <AdminUsersTab role={adminRole} />}
          {activeTab === 'settings' && <AdminSettingsTab role={adminRole} />}
        </main>
      </div>
    </div>
  );
};
