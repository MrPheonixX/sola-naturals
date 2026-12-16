import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Mail, MessageCircle, Plus, RefreshCw, Send } from 'lucide-react';

import { Alert } from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient } from '../../lib/supabase';
import { formatDubaiDateTime } from '../../lib/uae';

interface ContactMessage {
  id: string;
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
  created_at: string;
  sent_at: string | null;
}

const statusLabels: Record<ContactMessage['status'], string> = {
  NEW: 'بانتظار متابعة الإدارة',
  READ: 'قيد المتابعة',
  REPLIED: 'تم الرد',
  ARCHIVED: 'مغلقة',
};

export const CustomerMessagesTab: React.FC = () => {
  const { user, profile } = useAuth();

  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [replies, setReplies] = useState<ContactReply[]>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [showCompose, setShowCompose] = useState(false);

  const [subject, setSubject] = useState('');
  const [messageDraft, setMessageDraft] = useState('');
  const [replyDraft, setReplyDraft] = useState('');

  const loadMessages = useCallback(async () => {
    if (!user) return;

    setLoading(true);
    setError(null);

    try {
      const supabase = getSupabaseClient();

      const { data: messageData, error: messageError } = await (supabase as any)
        .from('contact_messages')
        .select('*')
        .eq('customer_user_id', user.id)
        .order('created_at', { ascending: false });

      if (messageError) throw messageError;

      const loadedMessages = (messageData ?? []) as ContactMessage[];

      setMessages(loadedMessages);

      const messageIds = loadedMessages.map((item) => item.id);

      if (messageIds.length === 0) {
        setReplies([]);
        setSelectedMessageId(null);
        return;
      }

      const { data: replyData, error: replyError } = await (supabase as any)
        .from('contact_message_replies')
        .select('*')
        .eq('channel', 'IN_APP')
        .in('contact_message_id', messageIds)
        .order('created_at', { ascending: true });

      if (replyError) throw replyError;

      setReplies((replyData ?? []) as ContactReply[]);
    } catch {
      setError('تعذر تحميل المحادثات. يرجى المحاولة مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  const selectedMessage = useMemo(
    () => messages.find((item) => item.id === selectedMessageId) ?? null,
    [messages, selectedMessageId],
  );

  const selectedReplies = useMemo(
    () =>
      replies.filter(
        (reply) => reply.contact_message_id === selectedMessageId,
      ),
    [replies, selectedMessageId],
  );

  const customerName =
    profile?.full_name?.trim() ||
    String(user?.user_metadata?.full_name ?? '').trim() ||
    user?.email?.split('@')[0] ||
    'عميل Sola';

  const customerEmail = user?.email?.trim().toLowerCase() ?? '';

  const handleCreateMessage = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!user) return;

    setError(null);
    setSuccess(null);

    if (!customerEmail) {
      setError('لا يوجد بريد إلكتروني مرتبط بحسابك.');
      return;
    }

    if (customerName.length < 2 || subject.trim().length < 2) {
      setError('يرجى التأكد من الاسم وموضوع الرسالة.');
      return;
    }

    if (messageDraft.trim().length < 5) {
      setError('يجب أن تحتوي الرسالة على خمسة أحرف على الأقل.');
      return;
    }

    setBusy(true);

    try {
      const supabase = getSupabaseClient();

      const { data, error: insertError } = await (supabase as any)
        .from('contact_messages')
        .insert({
          customer_user_id: user.id,
          name: customerName,
          email: customerEmail,
          phone: profile?.phone || null,
          subject: subject.trim(),
          message: messageDraft.trim(),
          status: 'NEW',
        })
        .select('*')
        .single();

      if (insertError) throw insertError;

      setSubject('');
      setMessageDraft('');
      setShowCompose(false);
      setSelectedMessageId(data.id);

      setSuccess('تم إرسال رسالتك إلى فريق Sola Naturals.');

      await loadMessages();
    } catch {
      setError('تعذر إرسال الرسالة. يرجى المحاولة مرة أخرى.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendReply = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!user || !selectedMessage) return;

    const content = replyDraft.trim();

    if (content.length < 1) {
      setError('اكتب رسالتك أولاً.');
      return;
    }

    setBusy(true);
    setError(null);
    setSuccess(null);

    try {
      const supabase = getSupabaseClient();

      const { error: insertError } = await (supabase as any)
        .from('contact_message_replies')
        .insert({
          contact_message_id: selectedMessage.id,
          admin_user_id: null,
          customer_user_id: user.id,
          sender_role: 'CUSTOMER',
          channel: 'IN_APP',
          reply: content,
          delivery_status: 'SENT',
          sent_at: new Date().toISOString(),
        });

      if (insertError) throw insertError;

      setReplyDraft('');
      setSuccess('تم إرسال ردك إلى الإدارة بنجاح.');

      await loadMessages();
    } catch {
      setError('تعذر إرسال ردك. يرجى المحاولة مرة أخرى.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <Spinner label="جارٍ تحميل رسائلك..." />;
  }

  return (
    <section className="space-y-5">

      {error && <Alert tone="error">{error}</Alert>}
      {success && <Alert tone="success">{success}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#232B24]">
            رسائلي ومحادثاتي
          </h2>

          <p className="mt-1 text-xs text-[#646D65]">
            تواصل مباشرة مع فريق Sola Naturals وتابع ردود الإدارة.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadMessages()}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E2D9C8] px-3 py-2 text-xs text-[#405343]"
          >
            <RefreshCw className="h-4 w-4" />
            تحديث
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedMessageId(null);
              setShowCompose(true);
              setError(null);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2F3B31] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            رسالة جديدة
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">

        {/* Conversation list */}

        <aside className="space-y-3 lg:col-span-4">

          {messages.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D5CCBB] bg-[#FAF7F2] p-6 text-center text-sm text-[#646D65]">
              لا توجد لديك محادثات حتى الآن.
            </div>
          ) : (
            messages.map((item) => {
              const lastReply = replies
                .filter((reply) => reply.contact_message_id === item.id)
                .at(-1);

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedMessageId(item.id);
                    setShowCompose(false);
                    setError(null);
                    setSuccess(null);
                  }}
                  className={`w-full rounded-2xl border p-4 text-right transition ${
                    selectedMessageId === item.id
                      ? 'border-[#526B53] bg-[#EEF2EA]'
                      : 'border-[#E2D9C8] bg-[#FAF7F2] hover:bg-[#F4EFE6]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#232B24]">
                      {item.subject}
                    </span>

                    <span className="shrink-0 text-[10px] text-[#646D65]">
                      {statusLabels[item.status]}
                    </span>
                  </div>

                  <p className="mt-2 line-clamp-2 text-xs leading-6 text-[#646D65]">
                    {lastReply?.reply ?? item.message}
                  </p>

                  <div className="mt-2 flex items-center justify-between text-[10px] text-[#858B84]">
                    <span>
                      {lastReply?.sender_role === 'ADMIN'
                        ? 'آخر رد: الإدارة'
                        : lastReply?.sender_role === 'CUSTOMER'
                          ? 'آخر رد: أنت'
                          : 'رسالة جديدة'}
                    </span>

                    <span>{formatDubaiDateTime(item.created_at)}</span>
                  </div>
                </button>
              );
            })
          )}

        </aside>

        {/* Conversation content */}

        <div className="min-w-0 lg:col-span-8">

          {showCompose ? (
            <form
              onSubmit={handleCreateMessage}
              className="space-y-4 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5"
            >
              <h3 className="text-lg font-bold text-[#232B24]">
                إرسال رسالة جديدة
              </h3>

              <div>
                <label className="mb-1 block text-xs font-semibold">
                  الموضوع
                </label>

                <input
                  required
                  minLength={2}
                  maxLength={150}
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="موضوع الرسالة"
                  className="w-full rounded-xl border border-[#E2D9C8] bg-white px-3 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">
                  الرسالة
                </label>

                <textarea
                  required
                  minLength={5}
                  maxLength={5000}
                  rows={7}
                  value={messageDraft}
                  onChange={(event) => setMessageDraft(event.target.value)}
                  placeholder="اكتب رسالتك إلى فريق المتجر..."
                  className="w-full rounded-xl border border-[#E2D9C8] bg-white p-3 text-sm leading-7"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setShowCompose(false)}
                  className="rounded-xl border border-[#E2D9C8] px-4 py-2 text-xs"
                >
                  إلغاء
                </button>

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2F3B31] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {busy ? 'جارٍ الإرسال...' : 'إرسال الرسالة'}
                </button>
              </div>
            </form>
          ) : selectedMessage ? (
            <div className="space-y-4 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5">

              <div className="border-b border-[#E2D9C8] pb-4">
                <h3 className="text-lg font-bold text-[#232B24]">
                  {selectedMessage.subject}
                </h3>

                <p className="mt-2 text-xs text-[#646D65]">
                  {statusLabels[selectedMessage.status]}
                  {' • '}
                  {formatDubaiDateTime(selectedMessage.created_at)}
                </p>
              </div>

              {/* Original message */}

              <div className="max-w-[90%] rounded-2xl rounded-br-sm border border-[#E2D9C8] bg-white p-4">
                <p className="mb-2 text-[11px] font-bold text-[#526B53]">
                  رسالتك
                </p>

                <p className="whitespace-pre-wrap text-sm leading-7 text-[#465147]">
                  {selectedMessage.message}
                </p>
              </div>

              {/* Replies */}

              <div className="space-y-4">
                {selectedReplies.map((reply) => (
                  <div
                    key={reply.id}
                    className={`flex ${
                      reply.sender_role === 'ADMIN'
                        ? 'justify-start'
                        : 'justify-end'
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl border p-4 ${
                        reply.sender_role === 'ADMIN'
                          ? 'rounded-br-sm border-[#D5DCCF] bg-[#EEF2EA]'
                          : 'rounded-bl-sm border-[#E2D9C8] bg-white'
                      }`}
                    >
                      <div className="mb-2 flex items-center gap-2 text-[11px] font-bold text-[#526B53]">
                        {reply.sender_role === 'ADMIN' ? (
                          <>
                            <MessageCircle className="h-3.5 w-3.5" />
                            فريق Sola Naturals
                          </>
                        ) : (
                          <>
                            <Mail className="h-3.5 w-3.5" />
                            أنت
                          </>
                        )}
                      </div>

                      <p className="whitespace-pre-wrap text-sm leading-7 text-[#465147]">
                        {reply.reply}
                      </p>

                      <p className="mt-2 text-[10px] text-[#858B84]">
                        {formatDubaiDateTime(reply.created_at)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Reply form */}

              <form
                onSubmit={handleSendReply}
                className="space-y-3 border-t border-[#E2D9C8] pt-5"
              >
                <label className="block text-sm font-bold text-[#232B24]">
                  اكتب ردك
                </label>

                <textarea
                  required
                  maxLength={5000}
                  rows={4}
                  value={replyDraft}
                  onChange={(event) => setReplyDraft(event.target.value)}
                  placeholder="اكتب رسالتك..."
                  className="w-full rounded-xl border border-[#E2D9C8] bg-white p-3 text-sm leading-7"
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy || !replyDraft.trim()}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2F3B31] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    إرسال الرد
                  </button>
                </div>
              </form>

            </div>
          ) : (
            <div className="flex min-h-64 items-center justify-center rounded-2xl border border-dashed border-[#D5CCBB] bg-[#FAF7F2]/50 p-8 text-center text-sm text-[#646D65]">
              اختر محادثة من القائمة أو أنشئ رسالة جديدة.
            </div>
          )}

        </div>
      </div>
    </section>
  );
};
