import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, MessageCircle } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import {
  ORDER_STATUS_BADGE_CLASSES,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../lib/constants';
import { getSupabaseClient, invokeEdgeFunction } from '../../lib/supabase';
import {
  buildWhatsAppOrderLink,
  formatAed,
  formatDubaiDateTime,
  getEmirateArabicLabel,
} from '../../lib/uae';
import type { Order, OrderStatus, PaymentStatus } from '../../types/database';

const ALL_STATUSES: OrderStatus[] = [
  'Pending Review',
  'Awaiting Payment Verification',
  'Confirmed',
  'Preparing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

export const AdminOrdersTab: React.FC<{ initialOrderId?: string | null }> = ({
  initialOrderId,
}) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [loadingProof, setLoadingProof] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const loadOrders = useCallback(async (syncSelectedId?: string) => {
    setLoading(true);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*), order_status_history(*)')
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      setMsg({ tone: 'error', text: 'تعذر تحميل الطلبات.' });
    } else {
      const list = (data as Order[]) ?? [];
      setOrders(list);
      const targetId = syncSelectedId ?? initialOrderId;
      if (targetId) {
        const match = list.find((o) => o.id === targetId);
        if (match) {
          setSelectedOrder(match);
          setAdminNotes(match.admin_notes || '');
        }
      }
    }
    setLoading(false);
  }, [initialOrderId]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const openOrder = (ord: Order) => {
    setSelectedOrder(ord);
    setAdminNotes(ord.admin_notes || '');
    setProofUrl(null);
    setMsg(null);
  };

  const handleLoadProofUrl = async (orderId: string) => {
    setLoadingProof(true);
    setMsg(null);
    const { data, error } = await invokeEdgeFunction<{ signed_url?: string }>(
      'get-payment-proof-url',
      { order_id: orderId },
    );
    setLoadingProof(false);
    if (error || !data?.signed_url) {
      setMsg({ tone: 'error', text: error || 'تعذر فتح إيصال الدفع.' });
    } else {
      setProofUrl(data.signed_url);
    }
  };

  const handleUpdateStatus = async (newStatus: OrderStatus) => {
    if (!selectedOrder) return;
    setSaving(true);
    setMsg(null);
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('orders')
      .update({ status: newStatus })
      .eq('id', selectedOrder.id);

    if (error) {
      setSaving(false);
      setMsg({ tone: 'error', text: 'تعذر تحديث حالة الطلب.' });
      return;
    }

    if (newStatus === 'Cancelled' || newStatus === 'Confirmed' || newStatus === 'Delivered') {
      await invokeEdgeFunction('process-notifications', {
        order_id: selectedOrder.id,
        event_type: newStatus === 'Cancelled' ? 'ORDER_CANCELLED' : 'ORDER_STATUS_UPDATED',
      });
    }

    await loadOrders(selectedOrder.id);
    setSaving(false);
    setMsg({ tone: 'success', text: 'تم تحديث حالة الطلب بنجاح.' });
  };

  const handleUpdatePaymentStatus = async (newPayStatus: PaymentStatus) => {
    if (!selectedOrder) return;
    setSaving(true);
    setMsg(null);
    const supabase = getSupabaseClient();
    const nextOrderStatus: OrderStatus =
      newPayStatus === 'VERIFIED' && selectedOrder.status === 'Awaiting Payment Verification'
        ? 'Pending Review'
        : selectedOrder.status;

    const { error } = await supabase
      .from('orders')
      .update({ payment_status: newPayStatus, status: nextOrderStatus })
      .eq('id', selectedOrder.id);

    setSaving(false);
    if (error) {
      setMsg({ tone: 'error', text: 'تعذر تحديث حالة الدفع.' });
    } else {
      await loadOrders(selectedOrder.id);
      setMsg({ tone: 'success', text: 'تم تحديث حالة الدفع بنجاح.' });
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedOrder) return;
    setSaving(true);
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('orders')
      .update({ admin_notes: adminNotes.trim() })
      .eq('id', selectedOrder.id);
    setSaving(false);
    if (error) {
      setMsg({ tone: 'error', text: 'تعذر حفظ الملاحظات.' });
    } else {
      await loadOrders(selectedOrder.id);
      setMsg({ tone: 'success', text: 'تم حفظ الملاحظات الإدارية.' });
    }
  };

  const filtered = orders.filter((o) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      o.order_number.toLowerCase().includes(q) ||
      o.customer_name.toLowerCase().includes(q) ||
      o.customer_phone.toLowerCase().includes(q);
    const matchesStatus = !statusFilter || o.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const waLink = selectedOrder
    ? buildWhatsAppOrderLink(selectedOrder.customer_phone, selectedOrder.order_number)
    : null;

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-[#232B24]">إدارة الطلبات</h2>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="بحث برقم الطلب، اسم العميل، أو الهاتف..."
          className="w-full max-w-sm rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] px-3.5 py-2 text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] px-3.5 py-2 text-sm"
        >
          <option value="">جميع الحالات</option>
          {ALL_STATUSES.map((st) => (
            <option key={st} value={st}>
              {ORDER_STATUS_LABELS[st]}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="overflow-x-auto rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] lg:col-span-7">
            <table className="w-full text-right text-xs sm:text-sm">
              <thead className="border-b border-[#E2D9C8] bg-[#F4EFE6]/70 text-xs text-[#646D65]">
                <tr>
                  <th className="p-3">رقم الطلب</th>
                  <th className="p-3">العميل</th>
                  <th className="p-3">الإجمالي (AED)</th>
                  <th className="p-3">الحالة</th>
                  <th className="p-3">التاريخ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2D9C8]">
                {filtered.map((ord) => (
                  <tr
                    key={ord.id}
                    onClick={() => openOrder(ord)}
                    className={`cursor-pointer transition hover:bg-[#EFE9DF]/60 ${
                      selectedOrder?.id === ord.id ? 'bg-[#EFE9DF]' : ''
                    }`}
                  >
                    <td className="p-3 font-bold text-[#2F3B31]">{ord.order_number}</td>
                    <td className="p-3">{ord.customer_name}</td>
                    <td className="p-3 font-semibold">{formatAed(ord.total)}</td>
                    <td className="p-3">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] ${
                          ORDER_STATUS_BADGE_CLASSES[ord.status]
                        }`}
                      >
                        {ORDER_STATUS_LABELS[ord.status]}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-[#646D65]">
                      {formatDubaiDateTime(ord.created_at)}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-[#646D65]">
                      لا توجد طلبات مطابقة.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-5">
            {!selectedOrder ? (
              <div className="rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/40 p-8 text-center text-sm text-[#646D65]">
                اختر طلباً من القائمة لعرض تفاصيله وإدارته.
              </div>
            ) : (
              <div className="space-y-5 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5 text-sm">
                <div className="flex items-start justify-between gap-2 border-b border-[#E2D9C8] pb-4">
                  <div>
                    <h3 className="text-lg font-bold text-[#232B24]">
                      {selectedOrder.order_number}
                    </h3>
                    <p className="text-xs text-[#646D65]">
                      {formatDubaiDateTime(selectedOrder.created_at)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-medium ${
                      ORDER_STATUS_BADGE_CLASSES[selectedOrder.status]
                    }`}
                  >
                    {ORDER_STATUS_LABELS[selectedOrder.status]}
                  </span>
                </div>

                {/* WhatsApp Customer Communication */}
                {waLink && (
                  <a
                    href={waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2F3B31] px-4 py-2.5 text-xs font-semibold text-[#FAF7F2] hover:bg-[#4A5D4E]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>التواصل مع العميل عبر واتساب</span>
                  </a>
                )}

                {/* Customer & UAE Delivery Info */}
                <div className="space-y-1 rounded-xl bg-[#F4EFE6]/60 p-4 text-xs">
                  <p className="font-bold text-[#232B24]">{selectedOrder.customer_name}</p>
                  <p dir="ltr" className="text-left text-[#4A5D4E]">
                    {selectedOrder.customer_phone}
                  </p>
                  {selectedOrder.customer_email && (
                    <p dir="ltr" className="text-left text-[#646D65]">
                      {selectedOrder.customer_email}
                    </p>
                  )}
                  <p className="pt-2 leading-relaxed text-[#232B24]">
                    {getEmirateArabicLabel(selectedOrder.emirate)} — {selectedOrder.city}،{' '}
                    {selectedOrder.area}، شارع {selectedOrder.street}، مبنى{' '}
                    {selectedOrder.building}، وحدة {selectedOrder.unit_number}
                  </p>
                  {selectedOrder.delivery_instructions && (
                    <p className="text-[#646D65]">
                      ملاحظات التوصيل: {selectedOrder.delivery_instructions}
                    </p>
                  )}
                </div>

                {/* Items Snapshot */}
                <div className="space-y-2 border-y border-[#E2D9C8] py-4 text-xs">
                  <p className="font-bold text-[#232B24]">المنتجات المطلوبة:</p>
                  {(selectedOrder.order_items ?? []).map((item) => (
                    <div key={item.id} className="flex justify-between">
                      <span>
                        {item.product_name_snapshot} × {item.quantity} (
                        {formatAed(item.unit_price)})
                      </span>
                      <span className="font-semibold">{formatAed(item.line_total)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between pt-2 text-[#646D65]">
                    <span>المجموع الفرعي</span>
                    <span>{formatAed(selectedOrder.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#646D65]">
                    <span>الشحن</span>
                    <span>{formatAed(selectedOrder.shipping_fee)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-[#2F3B31]">
                    <span>الإجمالي</span>
                    <span>{formatAed(selectedOrder.total)}</span>
                  </div>
                </div>

                {/* Payment Verification */}
                <div className="space-y-2 text-xs">
                  <p className="font-bold text-[#232B24]">
                    وسيلة الدفع:{' '}
                    {PAYMENT_METHOD_LABELS[selectedOrder.payment_method] ??
                      selectedOrder.payment_method}
                  </p>
                  <p className="text-[#646D65]">
                    حالة الدفع:{' '}
                    <strong>
                      {PAYMENT_STATUS_LABELS[selectedOrder.payment_status] ??
                        selectedOrder.payment_status}
                    </strong>
                  </p>
                  {selectedOrder.payment_reference && (
                    <p className="text-[#646D65]">المرجع: {selectedOrder.payment_reference}</p>
                  )}

                  {selectedOrder.transfer_proof_path && (
                    <div className="space-y-2 pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        loading={loadingProof}
                        onClick={() => handleLoadProofUrl(selectedOrder.id)}
                      >
                        عرض إيصال التحويل (رابط خاص مؤقت)
                      </Button>
                      {proofUrl && (
                        <a
                          href={proofUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A5D4E] underline mr-3"
                        >
                          <span>فتح الإيصال</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={saving}
                      onClick={() => handleUpdatePaymentStatus('VERIFIED')}
                    >
                      تأكيد استلام الدفع
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={saving}
                      onClick={() => handleUpdatePaymentStatus('REJECTED')}
                    >
                      رفض الإيصال
                    </Button>
                  </div>
                </div>

                {/* Order Status Update */}
                <div className="space-y-2 border-t border-[#E2D9C8] pt-4 text-xs">
                  <label className="block font-bold text-[#232B24]">تحديث حالة الطلب:</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_STATUSES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={saving || selectedOrder.status === st}
                        onClick={() => handleUpdateStatus(st)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition ${
                          selectedOrder.status === st
                            ? 'border-[#2F3B31] bg-[#2F3B31] text-[#FAF7F2]'
                            : 'border-[#E2D9C8] bg-[#F4EFE6]/50 hover:bg-[#EFE9DF]'
                        }`}
                      >
                        {ORDER_STATUS_LABELS[st]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Private Admin Notes */}
                <div className="space-y-2 border-t border-[#E2D9C8] pt-4 text-xs">
                  <label className="block font-bold text-[#232B24]">
                    ملاحظات إدارية خاصة (لا يراها العميل):
                  </label>
                  <textarea
                    rows={3}
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 p-2.5 text-xs"
                  />
                  <Button size="sm" variant="outline" loading={saving} onClick={handleSaveNotes}>
                    حفظ الملاحظات
                  </Button>
                </div>

                {/* Status History */}
                {(selectedOrder.order_status_history ?? []).length > 0 && (
                  <div className="border-t border-[#E2D9C8] pt-4 text-xs">
                    <p className="mb-2 font-bold text-[#232B24]">سجل الحالات:</p>
                    <ul className="space-y-1.5 text-[#646D65]">
                      {[...(selectedOrder.order_status_history ?? [])]
                        .sort((a, b) => b.created_at.localeCompare(a.created_at))
                        .map((h) => (
                          <li key={h.id}>
                            {ORDER_STATUS_LABELS[h.new_status as OrderStatus] ?? h.new_status} —{' '}
                            {formatDubaiDateTime(h.created_at)}
                          </li>
                        ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
