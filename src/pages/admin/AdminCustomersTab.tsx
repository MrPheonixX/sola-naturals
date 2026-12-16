import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  Clock,
  Eye,
  EyeOff,
  Mail,
  MessageCircle,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';

import { Alert } from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import { getSupabaseClient } from '../../lib/supabase';
import { formatDubaiDateTime } from '../../lib/uae';
import type { CustomerProfile } from '../../types/database';

interface ContactMsg {
  id: string;
  customer_user_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: 'NEW' | 'READ' | 'REPLIED' | 'ARCHIVED';
  created_at: string;
}

interface ContactReply {
  id: string;
  contact_message_id: string;
  admin_user_id: string | null;
  customer_user_id: string | null;
  sender_role: 'ADMIN' | 'CUSTOMER';
  channel: 'EMAIL' | 'WHATSAPP' | 'IN_APP';
  reply: string;
  delivery_status: 'PENDING' | 'SENT' | 'FAILED' | 'MANUAL';
  provider_message_id: string | null;
  error_message: string | null;
  created_at: string;
  sent_at: string | null;
}

type MessageFilter = 'ALL' | 'UNREAD' | 'ACTIVE' | 'ARCHIVED';
type ReplyChannel = 'EMAIL' | 'WHATSAPP' | 'IN_APP';

const messageStatusLabels: Record<ContactMsg['status'], string> = {
  NEW: 'جديدة',
  READ: 'مقروءة',
  REPLIED: 'تم الرد',
  ARCHIVED: 'مؤرشفة',
};

const replyStatusLabels: Record<ContactReply['delivery_status'], string> = {
  PENDING: 'بانتظار الإرسال',
  SENT: 'تم الإرسال',
  FAILED: 'فشل الإرسال',
  MANUAL: 'تم التعامل يدويًا',
};

const messageStatusClasses: Record<ContactMsg['status'], string> = {
  NEW: 'border-amber-300 bg-amber-50 text-amber-800',
  READ: 'border-[#D5DCCF] bg-[#EEF2EA] text-[#465C49]',
  REPLIED: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  ARCHIVED: 'border-gray-200 bg-gray-100 text-gray-600',
};

const replyStatusClasses: Record<ContactReply['delivery_status'], string> = {
  PENDING: 'bg-amber-50 text-amber-800',
  SENT: 'bg-emerald-50 text-emerald-800',
  FAILED: 'bg-red-50 text-red-800',
  MANUAL: 'bg-blue-50 text-blue-800',
};

const buttonClass =
  'inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50';

function getWhatsAppNumber(phone: string | null): string {
  const digits = (phone ?? '').replace(/\D/g, '');

  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0')) return `971${digits.slice(1)}`;

  return digits;
}

function getReplyLink(
  reply: ContactReply,
  message: ContactMsg,
): string | null {
  if (reply.channel === 'IN_APP') return null;

  if (reply.channel === 'EMAIL') {
    if (!message.email) return null;

    const subject = encodeURIComponent(`رد: ${message.subject}`);
    const body = encodeURIComponent(reply.reply);

    return `mailto:${message.email}?subject=${subject}&body=${body}`;
  }

  const phone = getWhatsAppNumber(message.phone);

  if (!phone) return null;

  return `https://wa.me/${phone}?text=${encodeURIComponent(reply.reply)}`;
}

export const AdminCustomersTab: React.FC = () => {
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [messages, setMessages] = useState<ContactMsg[]>([]);
  const [replies, setReplies] = useState<ContactReply[]>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [replyLoadError, setReplyLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [messageFilter, setMessageFilter] = useState<MessageFilter>('ALL');

  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);

  const [replyChannel, setReplyChannel] = useState<ReplyChannel>('EMAIL');
  const [replyDraft, setReplyDraft] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setReplyLoadError(null);

    try {
      const supabase = getSupabaseClient();

      const [customerResult, messageResult, replyResult] = await Promise.all([
        supabase
          .from('customer_profiles')
          .select('*')
          .order('created_at', { ascending: false }),

        supabase
          .from('contact_messages')
          .select('*')
          .order('created_at', { ascending: false }),

        (supabase as any)
          .from('contact_message_replies')
          .select('*')
          .order('created_at', { ascending: true }),
      ]);

      if (customerResult.error || messageResult.error) {
        setError('تعذر تحميل بيانات العملاء والرسائل.');
        return;
      }

      setCustomers((customerResult.data as CustomerProfile[]) ?? []);
      setMessages((messageResult.data as ContactMsg[]) ?? []);

      if (replyResult.error) {
        setReplies([]);
        setReplyLoadError(
          'تعذر تحميل سجل الردود. تحقق من صلاحيات جدول contact_message_replies.',
        );
      } else {
        setReplies((replyResult.data as ContactReply[]) ?? []);
      }
    } catch {
      setError('حدث خطأ أثناء الاتصال بقاعدة البيانات.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const normalizedSearch = search.trim().toLowerCase();

  const filteredCustomers = useMemo(
    () =>
      customers.filter(
        (customer) =>
          (customer.full_name ?? '').toLowerCase().includes(normalizedSearch) ||
          (customer.phone ?? '').toLowerCase().includes(normalizedSearch),
      ),
    [customers, normalizedSearch],
  );

  const filteredMessages = useMemo(() => {
    return messages.filter((message) => {
      const matchesSearch =
        !normalizedSearch ||
        message.name.toLowerCase().includes(normalizedSearch) ||
        message.email.toLowerCase().includes(normalizedSearch) ||
        message.subject.toLowerCase().includes(normalizedSearch) ||
        message.message.toLowerCase().includes(normalizedSearch) ||
        (message.phone ?? '').toLowerCase().includes(normalizedSearch);

      if (!matchesSearch) return false;

      if (messageFilter === 'UNREAD') return message.status === 'NEW';
      if (messageFilter === 'ACTIVE') return message.status !== 'ARCHIVED';
      if (messageFilter === 'ARCHIVED') return message.status === 'ARCHIVED';

      return true;
    });
  }, [messages, messageFilter, normalizedSearch]);

  const selectedMessage = useMemo(
    () => messages.find((message) => message.id === selectedMessageId) ?? null,
    [messages, selectedMessageId],
  );

  const selectedReplies = useMemo(
    () =>
      replies
        .filter((reply) => reply.contact_message_id === selectedMessageId)
        .sort(
          (a, b) =>
            new Date(a.created_at).getTime() -
            new Date(b.created_at).getTime(),
        ),
    [replies, selectedMessageId],
  );

  useEffect(() => {
    if (selectedMessage) {
      setReplyChannel(
        selectedMessage.customer_user_id ? 'IN_APP' : 'EMAIL',
      );
    }
  }, [selectedMessage?.id, selectedMessage?.customer_user_id]);

  const unreadCount = messages.filter(
    (message) => message.status === 'NEW',
  ).length;

  const archivedCount = messages.filter(
    (message) => message.status === 'ARCHIVED',
  ).length;

  const changeMessageStatus = async (
    messageId: string,
    status: ContactMsg['status'],
  ) => {
    setBusy(true);
    setActionError(null);

    try {
      const supabase = getSupabaseClient();

      const { error: updateError } = await supabase
        .from('contact_messages')
        .update({ status })
        .eq('id', messageId);

      if (updateError) throw updateError;

      setMessages((previous) =>
        previous.map((message) =>
          message.id === messageId ? { ...message, status } : message,
        ),
      );
    } catch {
      setActionError('تعذر تحديث حالة الرسالة.');
    } finally {
      setBusy(false);
    }
  };

  const openMessage = async (message: ContactMsg) => {
    setSelectedMessageId(message.id);
    setReplyDraft('');
    setActionError(null);

    if (message.status === 'NEW') {
      await changeMessageStatus(message.id, 'READ');
    }
  };

  const deleteMessage = async (message: ContactMsg) => {
    const confirmed = window.confirm(
      `هل تريد حذف رسالة "${message.subject}" نهائيًا؟\n\nسيتم حذف سجل الردود المرتبط بها أيضًا.`,
    );

    if (!confirmed) return;

    setBusy(true);
    setActionError(null);

    try {
      const supabase = getSupabaseClient();

      const { error: deleteError } = await supabase
        .from('contact_messages')
        .delete()
        .eq('id', message.id);

      if (deleteError) throw deleteError;

      setMessages((previous) =>
        previous.filter((item) => item.id !== message.id),
      );

      setReplies((previous) =>
        previous.filter((reply) => reply.contact_message_id !== message.id),
      );

      if (selectedMessageId === message.id) {
        setSelectedMessageId(null);
        setReplyDraft('');
      }
    } catch {
      setActionError('تعذر حذف الرسالة. تحقق من صلاحيات الإدارة.');
    } finally {
      setBusy(false);
    }
  };

  const saveReply = async () => {
    if (!selectedMessage) return;

    const content = replyDraft.trim();

    if (content.length < 1) {
      setActionError('اكتب نص الرد أولًا.');
      return;
    }

    if (replyChannel === 'EMAIL' && !selectedMessage.email) {
      setActionError('لا يوجد بريد إلكتروني مسجل لهذه الرسالة.');
      return;
    }

    if (
      replyChannel === 'WHATSAPP' &&
      !getWhatsAppNumber(selectedMessage.phone)
    ) {
      setActionError('لا يوجد رقم هاتف صالح للتواصل عبر واتساب.');
      return;
    }

    if (replyChannel === 'IN_APP' && !selectedMessage.customer_user_id) {
      setActionError(
        'هذه الرسالة غير مرتبطة بحساب عميل. استخدم البريد أو واتساب.',
      );
      return;
    }

    setBusy(true);
    setActionError(null);

    try {
      const supabase = getSupabaseClient();

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error('تعذر تحديد حساب المدير الحالي.');
      }

      const isInApp = replyChannel === 'IN_APP';
      const now = new Date().toISOString();

      const { data, error: insertError } = await (supabase as any)
        .from('contact_message_replies')
        .insert({
          contact_message_id: selectedMessage.id,
          admin_user_id: user.id,
          customer_user_id: null,
          sender_role: 'ADMIN',
          channel: replyChannel,
          reply: content,
          delivery_status: isInApp ? 'SENT' : 'PENDING',
          sent_at: isInApp ? now : null,
        })
        .select('*')
        .single();

      if (insertError) throw insertError;

      setReplies((previous) => [...previous, data as ContactReply]);
      setReplyDraft('');

      if (isInApp) {
        const { error: statusError } = await supabase
          .from('contact_messages')
          .update({ status: 'REPLIED' })
          .eq('id', selectedMessage.id);

        if (statusError) {
          setActionError(
            'تم إرسال الرد داخل المتجر، لكن تعذر تحديث حالة الرسالة.',
          );
        } else {
          setMessages((previous) =>
            previous.map((message) =>
              message.id === selectedMessage.id
                ? { ...message, status: 'REPLIED' }
                : message,
            ),
          );
        }
      }
    } catch {
      setActionError('تعذر حفظ الرد في قاعدة البيانات.');
    } finally {
      setBusy(false);
    }
  };

  const confirmReplySent = async (reply: ContactReply) => {
    if (reply.channel === 'IN_APP') return;

    const message = messages.find(
      (item) => item.id === reply.contact_message_id,
    );

    if (!message) return;

    const confirmed = window.confirm(
      reply.channel === 'EMAIL'
        ? 'هل أرسلت الرد بالفعل من برنامج البريد الإلكتروني؟'
        : 'هل أرسلت الرد بالفعل عبر واتساب؟',
    );

    if (!confirmed) return;

    setBusy(true);
    setActionError(null);

    const finalStatus: ContactReply['delivery_status'] =
      reply.channel === 'EMAIL' ? 'SENT' : 'MANUAL';

    const now = new Date().toISOString();

    try {
      const supabase = getSupabaseClient();

      const { error: updateError } = await (supabase as any)
        .from('contact_message_replies')
        .update({
          delivery_status: finalStatus,
          sent_at: now,
        })
        .eq('id', reply.id);

      if (updateError) throw updateError;

      setReplies((previous) =>
        previous.map((item) =>
          item.id === reply.id
            ? {
                ...item,
                delivery_status: finalStatus,
                sent_at: now,
              }
            : item,
        ),
      );

      if (message.status !== 'ARCHIVED') {
        const { error: messageError } = await supabase
          .from('contact_messages')
          .update({ status: 'REPLIED' })
          .eq('id', message.id);

        if (!messageError) {
          setMessages((previous) =>
            previous.map((item) =>
              item.id === message.id
                ? { ...item, status: 'REPLIED' }
                : item,
            ),
          );
        }
      }
    } catch {
      setActionError('تعذر تحديث حالة الرد في قاعدة البيانات.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <Spinner label="جارٍ تحميل العملاء والرسائل..." />;
  }

  return (
    <div className="space-y-10">
      {error && <Alert tone="error">{error}</Alert>}
      {actionError && <Alert tone="error">{actionError}</Alert>}
      {replyLoadError && <Alert tone="warning">{replyLoadError}</Alert>}

      {/* Customers */}

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-[#232B24]">
            العملاء المسجلون
          </h2>
          <p className="text-xs text-[#646D65]">
            بيانات العملاء المصرح للمدراء بعرضها داخل دولة الإمارات.
          </p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="بحث بالاسم أو رقم الهاتف أو محتوى الرسائل..."
          className="w-full max-w-lg rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] px-3.5 py-2.5 text-sm outline-none focus:border-[#71836E]"
        />

        <div className="overflow-x-auto rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2]">
          <table className="w-full text-right text-sm">
            <thead className="border-b border-[#E2D9C8] bg-[#F4EFE6]/70 text-xs text-[#646D65]">
              <tr>
                <th className="p-3.5">الاسم الكامل</th>
                <th className="p-3.5">الهاتف الإماراتي</th>
                <th className="p-3.5">تاريخ التسجيل</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#E2D9C8]">
              {filteredCustomers.map((customer) => (
                <tr key={customer.user_id}>
                  <td className="p-3.5 font-semibold">
                    {customer.full_name || '—'}
                  </td>
                  <td className="p-3.5 text-xs" dir="ltr">
                    {customer.phone || '—'}
                  </td>
                  <td className="p-3.5 text-xs text-[#646D65]">
                    {formatDubaiDateTime(customer.created_at)}
                  </td>
                </tr>
              ))}

              {filteredCustomers.length === 0 && (
                <tr>
                  <td colSpan={3} className="p-8 text-center text-[#646D65]">
                    لا يوجد عملاء مسجلون.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Contact inbox */}

      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#232B24]">
              صندوق رسائل التواصل
            </h2>
            <p className="mt-1 text-xs text-[#646D65]">
              إدارة الرسائل الواردة والردود والمراسلات السابقة.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={busy}
            className={`${buttonClass} border-[#D5DCCF] bg-[#EEF2EA] text-[#405343]`}
          >
            <RotateCcw className="h-4 w-4" />
            تحديث البيانات
          </button>
        </div>

        {/* Statistics */}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] p-4">
            <p className="text-xs text-[#646D65]">إجمالي الرسائل</p>
            <p className="mt-1 text-2xl font-bold text-[#232B24]">
              {messages.length}
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs text-amber-800">غير مقروءة</p>
            <p className="mt-1 text-2xl font-bold text-amber-900">
              {unreadCount}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-xs text-emerald-800">تم الرد عليها</p>
            <p className="mt-1 text-2xl font-bold text-emerald-900">
              {messages.filter((message) => message.status === 'REPLIED').length}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <p className="text-xs text-gray-600">المؤرشفة</p>
            <p className="mt-1 text-2xl font-bold text-gray-800">
              {archivedCount}
            </p>
          </div>
        </div>

        {/* Filters */}

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['ALL', 'جميع الرسائل'],
              ['UNREAD', 'غير مقروءة'],
              ['ACTIVE', 'الواردة والنشطة'],
              ['ARCHIVED', 'الأرشيف'],
            ] as const
          ).map(([filter, label]) => (
            <button
              key={filter}
              type="button"
              onClick={() => setMessageFilter(filter)}
              className={`rounded-lg border px-4 py-2 text-xs font-medium transition ${
                messageFilter === filter
                  ? 'border-[#2F3B31] bg-[#2F3B31] text-white'
                  : 'border-[#E2D9C8] bg-[#FAF7F2] text-[#465147] hover:bg-[#F0EBE2]'
              }`}
            >
              {label}
              {filter === 'UNREAD' && unreadCount > 0 && (
                <span className="mr-2 rounded-full bg-amber-200 px-2 py-0.5 text-amber-900">
                  {unreadCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {messages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D5CCBB] p-10 text-center text-sm text-[#646D65]">
            لا توجد رسائل تواصل واردة حتى الآن.
          </div>
        ) : filteredMessages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D5CCBB] p-8 text-center text-sm text-[#646D65]">
            لا توجد رسائل تطابق البحث أو التصفية الحالية.
          </div>
        ) : (
          <div className="grid gap-5 xl:grid-cols-2">
            {/* Message list */}

            <div className="space-y-3">
              {filteredMessages.map((message) => {
                const isSelected = selectedMessageId === message.id;

                const messageReplies = replies.filter(
                  (reply) => reply.contact_message_id === message.id,
                );

                return (
                  <div
                    key={message.id}
                    className={`rounded-2xl border bg-[#FAF7F2] p-4 transition ${
                      isSelected
                        ? 'border-[#526B53] ring-1 ring-[#526B53]'
                        : 'border-[#E2D9C8]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void openMessage(message)}
                      className="w-full text-right"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {message.status === 'NEW' && (
                              <span className="h-2 w-2 rounded-full bg-amber-500" />
                            )}

                            <h3 className="font-bold text-[#232B24]">
                              {message.subject}
                            </h3>
                          </div>

                          <p className="mt-1 text-xs text-[#5F7464]">
                            {message.name}
                            {message.customer_user_id && (
                              <span className="mr-2 rounded-full bg-[#EEF2EA] px-2 py-0.5 text-[10px] text-[#405343]">
                                حساب عميل
                              </span>
                            )}
                          </p>
                        </div>

                        <span
                          className={`rounded-full border px-2.5 py-1 text-[11px] ${messageStatusClasses[message.status]}`}
                        >
                          {messageStatusLabels[message.status]}
                        </span>
                      </div>

                      <p className="mt-3 line-clamp-2 text-right text-xs leading-relaxed text-[#646D65]">
                        {message.message}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#777E76]">
                        <span>{formatDubaiDateTime(message.created_at)}</span>
                        <span>{messageReplies.length} رد</span>
                      </div>
                    </button>

                    <div className="mt-3 flex flex-wrap gap-2 border-t border-[#E8E1D6] pt-3">
                      {message.status === 'NEW' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void changeMessageStatus(message.id, 'READ')
                          }
                          className={`${buttonClass} border-[#D5DCCF] text-[#465C49]`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          تحديد كمقروءة
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void changeMessageStatus(message.id, 'NEW')
                          }
                          className={`${buttonClass} border-amber-200 text-amber-800`}
                        >
                          <EyeOff className="h-3.5 w-3.5" />
                          تحديد كغير مقروءة
                        </button>
                      )}

                      {message.status === 'ARCHIVED' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void changeMessageStatus(message.id, 'READ')
                          }
                          className={`${buttonClass} border-[#D5DCCF] text-[#465C49]`}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          استعادة
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void changeMessageStatus(message.id, 'ARCHIVED')
                          }
                          className={`${buttonClass} border-[#E2D9C8] text-[#646D65]`}
                        >
                          <Archive className="h-3.5 w-3.5" />
                          أرشفة
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void deleteMessage(message)}
                        className={`${buttonClass} border-red-200 text-red-700 hover:bg-red-50`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        حذف
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Selected message details */}

            <div className="min-w-0">
              {!selectedMessage ? (
                <div className="flex min-h-64 items-center justify-center rounded-2xl border border-dashed border-[#D5CCBB] bg-[#FAF7F2]/50 p-8 text-center text-sm text-[#646D65]">
                  اختر رسالة من القائمة لعرض تفاصيلها والرد عليها.
                </div>
              ) : (
                <div className="space-y-5 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5">
                  {/* Selected message */}

                  <div className="border-b border-[#E2D9C8] pb-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-lg font-bold text-[#232B24]">
                        {selectedMessage.subject}
                      </h3>

                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] ${messageStatusClasses[selectedMessage.status]}`}
                      >
                        {messageStatusLabels[selectedMessage.status]}
                      </span>
                    </div>

                    <div className="mt-4 space-y-2 text-xs">
                      <p>
                        <strong className="text-[#465147]">الاسم: </strong>
                        {selectedMessage.name}
                      </p>

                      <p className="flex items-center gap-2">
                        <Mail className="h-3.5 w-3.5 text-[#71836E]" />
                        <span dir="ltr">
                          {selectedMessage.email || 'لا يوجد'}
                        </span>
                      </p>

                      <p className="flex items-center gap-2">
                        <MessageCircle className="h-3.5 w-3.5 text-[#71836E]" />
                        <span dir="ltr">
                          {selectedMessage.phone || 'لا يوجد'}
                        </span>
                      </p>

                      {selectedMessage.customer_user_id && (
                        <p className="rounded-lg bg-[#EEF2EA] p-2 text-[#405343]">
                          هذه الرسالة مرتبطة بحساب عميل، ويمكن الرد عليها داخل
                          المتجر.
                        </p>
                      )}

                      <p className="flex items-center gap-2 text-[#777E76]">
                        <Clock className="h-3.5 w-3.5" />
                        {formatDubaiDateTime(selectedMessage.created_at)}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h4 className="mb-2 text-sm font-bold text-[#232B24]">
                      محتوى الرسالة
                    </h4>

                    <div className="whitespace-pre-wrap rounded-xl border border-[#E2D9C8] bg-white p-4 text-sm leading-7 text-[#465147]">
                      {selectedMessage.message}
                    </div>
                  </div>

                  {/* Reply history */}

                  <div className="space-y-3">
                    <h4 className="text-sm font-bold text-[#232B24]">
                      سجل المراسلات ({selectedReplies.length})
                    </h4>

                    {selectedReplies.length === 0 ? (
                      <p className="rounded-xl bg-[#F4EFE6] p-4 text-center text-xs text-[#646D65]">
                        لم يتم تسجيل أي رد على هذه الرسالة.
                      </p>
                    ) : (
                      selectedReplies.map((reply) => {
                        const replyLink = getReplyLink(reply, selectedMessage);

                        let replyTitle = 'رد عبر البريد الإلكتروني';

                        if (reply.sender_role === 'CUSTOMER') {
                          replyTitle = 'رد العميل داخل المتجر';
                        } else if (reply.channel === 'IN_APP') {
                          replyTitle = 'رد الإدارة داخل المتجر';
                        } else if (reply.channel === 'WHATSAPP') {
                          replyTitle = 'رد عبر واتساب';
                        }

                        return (
                          <div
                            key={reply.id}
                            className={`space-y-3 rounded-xl border p-4 ${
                              reply.sender_role === 'CUSTOMER'
                                ? 'border-amber-200 bg-amber-50/50'
                                : 'border-[#E2D9C8] bg-white'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#465147]">
                                {replyTitle}
                              </span>

                              <span
                                className={`rounded-full px-2.5 py-1 text-[10px] ${replyStatusClasses[reply.delivery_status]}`}
                              >
                                {replyStatusLabels[reply.delivery_status]}
                              </span>
                            </div>

                            <p className="whitespace-pre-wrap text-xs leading-7 text-[#646D65]">
                              {reply.reply}
                            </p>

                            <p className="text-[10px] text-[#858B84]">
                              تاريخ التسجيل:{' '}
                              {formatDubaiDateTime(reply.created_at)}
                            </p>

                            {reply.sent_at && (
                              <p className="text-[10px] text-emerald-700">
                                تاريخ الإرسال:{' '}
                                {formatDubaiDateTime(reply.sent_at)}
                              </p>
                            )}

                            {reply.delivery_status === 'PENDING' &&
                              reply.sender_role === 'ADMIN' &&
                              reply.channel !== 'IN_APP' && (
                                <div className="flex flex-wrap gap-2 border-t border-[#E8E1D6] pt-3">
                                  {replyLink ? (
                                    <a
                                      href={replyLink}
                                      target={
                                        reply.channel === 'WHATSAPP'
                                          ? '_blank'
                                          : undefined
                                      }
                                      rel={
                                        reply.channel === 'WHATSAPP'
                                          ? 'noopener noreferrer'
                                          : undefined
                                      }
                                      className={`${buttonClass} border-[#D5DCCF] bg-[#EEF2EA] text-[#405343]`}
                                    >
                                      {reply.channel === 'EMAIL' ? (
                                        <Mail className="h-3.5 w-3.5" />
                                      ) : (
                                        <MessageCircle className="h-3.5 w-3.5" />
                                      )}

                                      {reply.channel === 'EMAIL'
                                        ? 'فتح برنامج البريد'
                                        : 'فتح واتساب'}
                                    </a>
                                  ) : (
                                    <p className="text-xs text-red-700">
                                      لا تتوفر بيانات اتصال صالحة لهذا الرد.
                                    </p>
                                  )}

                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void confirmReplySent(reply)
                                    }
                                    className={`${buttonClass} border-emerald-200 text-emerald-800`}
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    تأكيد الإرسال
                                  </button>
                                </div>
                              )}

                            {(reply.channel === 'IN_APP' ||
                              reply.delivery_status === 'SENT' ||
                              reply.delivery_status === 'MANUAL') && (
                              <p className="border-t border-[#E8E1D6] pt-3 text-[11px] text-[#646D65]">
                                {reply.sender_role === 'CUSTOMER'
                                  ? 'هذه رسالة واردة من العميل داخل المتجر.'
                                  : reply.channel === 'IN_APP'
                                    ? 'وصل هذا الرد إلى حساب العميل داخل المتجر.'
                                    : 'تم تسجيل هذا الرد في سجل المراسلات.'}
                              </p>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Reply form */}

                  <div className="space-y-3 border-t border-[#E2D9C8] pt-5">
                    <h4 className="text-sm font-bold text-[#232B24]">
                      كتابة رد جديد
                    </h4>

                    <div>
                      <label
                        htmlFor="reply-channel"
                        className="mb-1.5 block text-xs font-medium text-[#465147]"
                      >
                        قناة الرد
                      </label>

                      <select
                        id="reply-channel"
                        value={replyChannel}
                        onChange={(event) =>
                          setReplyChannel(event.target.value as ReplyChannel)
                        }
                        className="w-full rounded-xl border border-[#E2D9C8] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#71836E]"
                      >
                        {selectedMessage.customer_user_id && (
                          <option value="IN_APP">
                            داخل المتجر — يظهر للعميل في حسابه
                          </option>
                        )}

                        <option value="EMAIL">
                          البريد الإلكتروني
                        </option>

                        <option value="WHATSAPP">
                          واتساب (يدوي)
                        </option>
                      </select>
                    </div>

                    {replyChannel === 'IN_APP' ? (
                      <p className="text-[11px] text-emerald-800">
                        سيصل الرد إلى صندوق مراسلات العميل داخل حسابه، وسيُحفظ
                        في سجل المحادثة مباشرة دون بريد إلكتروني أو واتساب.
                      </p>
                    ) : replyChannel === 'EMAIL' ? (
                      <p className="text-[11px] text-[#646D65]">
                        سيتم حفظ الرد وتجهيز رسالة عبر برنامج البريد. لا يوجد
                        إرسال تلقائي للبريد حاليًا.
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#646D65]">
                        سيتم حفظ الرد وتجهيز رابط واتساب. الإرسال يتم يدويًا
                        دون استخدام WhatsApp API.
                      </p>
                    )}

                    <textarea
                      value={replyDraft}
                      onChange={(event) => setReplyDraft(event.target.value)}
                      rows={6}
                      maxLength={10000}
                      placeholder="اكتب ردك على رسالة العميل..."
                      className="w-full resize-y rounded-xl border border-[#E2D9C8] bg-white p-3 text-sm leading-7 outline-none focus:border-[#71836E]"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[10px] text-[#858B84]">
                        {replyDraft.length} / 10000
                      </span>

                      <button
                        type="button"
                        onClick={() => void saveReply()}
                        disabled={
                          busy ||
                          !replyDraft.trim() ||
                          (replyChannel === 'EMAIL' && !selectedMessage.email) ||
                          (replyChannel === 'WHATSAPP' &&
                            !getWhatsAppNumber(selectedMessage.phone)) ||
                          (replyChannel === 'IN_APP' &&
                            !selectedMessage.customer_user_id)
                        }
                        className="inline-flex items-center gap-2 rounded-xl bg-[#2F3B31] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#405343] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Send className="h-4 w-4" />
                        {replyChannel === 'IN_APP'
                          ? 'إرسال الرد للعميل'
                          : 'حفظ وتجهيز الرد'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
