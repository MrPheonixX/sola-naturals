import React, { useCallback, useEffect, useState } from 'react';
import { Bell, RefreshCw, Unlink } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient, invokeEdgeFunction } from '../../lib/supabase';
import { formatDubaiDateTime } from '../../lib/uae';
import type {
  AdminNotificationTarget,
  AdminRole,
  NotificationQueueItem,
} from '../../types/database';

export const AdminNotificationsTab: React.FC<{ role: AdminRole }> = ({ role }) => {
  const { user } = useAuth();
  const isOwner = role === 'OWNER';

  const [targets, setTargets] = useState<AdminNotificationTarget[]>([]);
  const [queue, setQueue] = useState<NotificationQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [generatedCode, setGeneratedCode] = useState<{
    code: string;
    expires_at: string;
  } | null>(null);
  const [targetAdminUuid, setTargetAdminUuid] = useState('');
  const [generating, setGenerating] = useState(false);
  const [retrying, setRetrying] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabaseClient();
    const [tRes, qRes] = await Promise.all([
      supabase
        .from('admin_notification_targets')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('notification_queue')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);
    setTargets((tRes.data as AdminNotificationTarget[]) ?? []);
    setQueue((qRes.data as NotificationQueueItem[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleGenerateCode = async () => {
    if (!isOwner) return;
    setMsg(null);
    setGenerating(true);
    const { data, error } = await invokeEdgeFunction<{ code: string; expires_at: string }>(
      'admin-link-code',
      {
        action: 'generate',
        admin_user_id: targetAdminUuid.trim() || user?.id,
      },
    );
    setGenerating(false);
    if (error || !data?.code) {
      setMsg({ tone: 'error', text: error || 'تعذر إنشاء رمز الربط.' });
    } else {
      setGeneratedCode({ code: data.code, expires_at: data.expires_at });
      setMsg({
        tone: 'success',
        text: 'تم إنشاء رمز ربط مؤقت للاستخدام مرة واحدة خلال 15 دقيقة.',
      });
    }
  };

  const handleRevokeTarget = async (targetId: string) => {
    if (!isOwner) return;
    setMsg(null);
    const { error } = await invokeEdgeFunction('admin-link-code', {
      action: 'revoke',
      target_id: targetId,
    });
    if (error) {
      setMsg({ tone: 'error', text: error });
    } else {
      setMsg({ tone: 'success', text: 'تم إلغاء ارتباط تيليغرام بنجاح.' });
      await loadData();
    }
  };

  const handleRetryQueue = async (queueId?: string) => {
    setMsg(null);
    setRetrying(queueId ?? 'all');
    const { data, error } = await invokeEdgeFunction<{
      processed: number;
      sent: number;
      failed: number;
    }>('process-notifications', queueId ? { queue_id: queueId } : {});
    setRetrying(null);
    if (error) {
      setMsg({ tone: 'error', text: error });
    } else {
      setMsg({
        tone: 'success',
        text: `تمت معالجة ${data?.processed ?? 0} إشعاراً (نجاح: ${data?.sent ?? 0}، فشل: ${data?.failed ?? 0}).`,
      });
      await loadData();
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-bold text-[#232B24]">
          إشعارات تيليغرام الإدارية (Sola Naturals Notifications)
        </h2>
        <p className="text-xs text-[#646D65]">
          تُرسل الإشعارات برقم الطلب والإجمالي (AED) ووسيلة الدفع والحالة ورابط الإدارة فقط دون أي
          بيانات شخصية للعملاء.
        </p>
      </div>

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      {/* OWNER Linking Section */}
      {isOwner && (
        <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-[#232B24]">
            <Bell className="h-5 w-5 text-[#5F7464]" />
            <span>ربط حسابات المدراء ببوت تيليغرام</span>
          </div>
          <p className="text-xs leading-relaxed text-[#646D65]">
            1) افتح بوت <strong>Sola Naturals Notifications</strong> على تيليغرام وأرسل{' '}
            <code>/start</code>. 2) أنشئ رمز ربط مؤقت أدناه وأرسله للبوت خلال 15 دقيقة.
          </p>

          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-64 flex-1">
              <label className="mb-1 block text-xs font-semibold">
                معرف المدير UUID (اتركه فارغاً لحسابك الحالي)
              </label>
              <input
                type="text"
                dir="ltr"
                placeholder={user?.id ?? ''}
                value={targetAdminUuid}
                onChange={(e) => setTargetAdminUuid(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-xs text-left font-mono"
              />
            </div>
            <Button onClick={handleGenerateCode} loading={generating}>
              إنشاء رمز ربط مؤقت
            </Button>
          </div>

          {generatedCode && (
            <Alert tone="info" title="رمز الربط المؤقت (يظهر مرة واحدة فقط)">
              <p className="mt-1 font-mono text-lg font-bold tracking-widest" dir="ltr">
                {generatedCode.code}
              </p>
              <p className="mt-1 text-xs">
                ينتهي في: {formatDubaiDateTime(generatedCode.expires_at)}
              </p>
            </Alert>
          )}
        </div>
      )}

      {loading ? (
        <Spinner />
      ) : (
        <>
          {/* Linked Targets */}
          <div className="space-y-3">
            <h3 className="text-base font-bold text-[#232B24]">الحسابات المرتبطة بتيليغرام</h3>
            <div className="overflow-x-auto rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2]">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead className="border-b border-[#E2D9C8] bg-[#F4EFE6]/70 text-xs text-[#646D65]">
                  <tr>
                    <th className="p-3">معرف المدير</th>
                    <th className="p-3">معرف المحادثة</th>
                    <th className="p-3">المستخدم</th>
                    <th className="p-3">تاريخ الربط</th>
                    {isOwner && <th className="p-3">إجراء</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2D9C8]">
                  {targets.map((t) => (
                    <tr key={t.id}>
                      <td className="p-3 font-mono text-xs" dir="ltr">
                        {t.admin_user_id.slice(0, 8)}...
                      </td>
                      <td className="p-3 font-mono text-xs" dir="ltr">
                        {t.telegram_chat_id}
                      </td>
                      <td className="p-3 text-xs" dir="ltr">
                        {t.telegram_username ? `@${t.telegram_username}` : '—'}
                      </td>
                      <td className="p-3 text-xs text-[#646D65]">
                        {formatDubaiDateTime(t.created_at)}
                      </td>
                      {isOwner && (
                        <td className="p-3">
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => handleRevokeTarget(t.id)}
                          >
                            <Unlink className="h-3.5 w-3.5" />
                            <span>إلغاء الربط</span>
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {targets.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-[#646D65]">
                        لا توجد حسابات مرتبطة ببوت تيليغرام حتى الآن.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Notification Queue */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#232B24]">طابور الإشعارات</h3>
              <Button
                size="sm"
                variant="outline"
                loading={retrying === 'all'}
                onClick={() => handleRetryQueue()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>إعادة إرسال المعلقة والفاشلة</span>
              </Button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2]">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-[#E2D9C8] bg-[#F4EFE6]/70 text-[#646D65]">
                  <tr>
                    <th className="p-3">الحدث</th>
                    <th className="p-3">الحالة</th>
                    <th className="p-3">المحاولات</th>
                    <th className="p-3">آخر خطأ</th>
                    <th className="p-3">الإنشاء</th>
                    <th className="p-3">إعادة محاولة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2D9C8]">
                  {queue.map((q) => (
                    <tr key={q.id}>
                      <td className="p-3 font-semibold">{q.event_type}</td>
                      <td className="p-3">
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            q.status === 'SENT'
                              ? 'bg-[#2F6B48]/15 text-[#235237]'
                              : q.status === 'FAILED'
                                ? 'bg-[#9B3B3B]/15 text-[#7E2C2C]'
                                : 'bg-[#B08D57]/15 text-[#7A5E2E]'
                          }`}
                        >
                          {q.status}
                        </span>
                      </td>
                      <td className="p-3">
                        {q.attempts} / {q.max_attempts}
                      </td>
                      <td className="p-3 max-w-xs truncate text-[#9B3B3B]">
                        {q.last_error || '—'}
                      </td>
                      <td className="p-3 text-[#646D65]">{formatDubaiDateTime(q.created_at)}</td>
                      <td className="p-3">
                        {q.status !== 'SENT' && (
                          <Button
                            size="sm"
                            variant="outline"
                            loading={retrying === q.id}
                            onClick={() => handleRetryQueue(q.id)}
                          >
                            إعادة
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {queue.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-[#646D65]">
                        لا توجد إشعارات مسجلة في الطابور.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
