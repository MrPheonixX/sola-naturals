import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';

import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient } from '../../lib/supabase';
import { formatDubaiDateTime } from '../../lib/uae';

interface AppNotification {
  id: string;
  audience: 'ADMIN' | 'USER';
  recipient_user_id: string | null;
  notification_type: string;
  title: string;
  body: string;
  href: string | null;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export const NotificationBell: React.FC = () => {
  const { user, adminRole } = useAuth();
  const navigate = useNavigate();

  const isAdmin = adminRole === 'OWNER' || adminRole === 'ADMIN';

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [adminReadIds, setAdminReadIds] = useState<Set<string>>(new Set());

  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(
    async (silent = false) => {
      if (!user) {
        setNotifications([]);
        setAdminReadIds(new Set());
        setUnreadCount(0);
        setLoading(false);
        return;
      }

      if (!silent) setLoading(true);

      setError(null);

      try {
        const supabase = getSupabaseClient();

        if (isAdmin) {
          const [
            notificationsResult,
            totalResult,
            readCountResult,
          ] = await Promise.all([
            (supabase as any)
              .from('app_notifications')
              .select('*')
              .eq('audience', 'ADMIN')
              .order('created_at', { ascending: false })
              .limit(30),

            (supabase as any)
              .from('app_notifications')
              .select('id', { count: 'exact', head: true })
              .eq('audience', 'ADMIN'),

            (supabase as any)
              .from('app_notification_reads')
              .select('notification_id', {
                count: 'exact',
                head: true,
              })
              .eq('user_id', user.id),
          ]);

          if (notificationsResult.error) throw notificationsResult.error;
          if (totalResult.error) throw totalResult.error;
          if (readCountResult.error) throw readCountResult.error;

          const loaded = (notificationsResult.data ?? []) as AppNotification[];

          setNotifications(loaded);

          const ids = loaded.map((item) => item.id);

          if (ids.length > 0) {
            const { data: receiptData, error: receiptError } =
              await (supabase as any)
                .from('app_notification_reads')
                .select('notification_id')
                .eq('user_id', user.id)
                .in('notification_id', ids);

            if (receiptError) throw receiptError;

            setAdminReadIds(
              new Set(
                (receiptData ?? []).map(
                  (item: { notification_id: string }) =>
                    item.notification_id,
                ),
              ),
            );
          } else {
            setAdminReadIds(new Set());
          }

          setUnreadCount(
            Math.max(
              0,
              (totalResult.count ?? 0) -
                (readCountResult.count ?? 0),
            ),
          );
        } else {
          const [notificationsResult, unreadResult] = await Promise.all([
            (supabase as any)
              .from('app_notifications')
              .select('*')
              .eq('audience', 'USER')
              .eq('recipient_user_id', user.id)
              .order('created_at', { ascending: false })
              .limit(30),

            (supabase as any)
              .from('app_notifications')
              .select('id', { count: 'exact', head: true })
              .eq('audience', 'USER')
              .eq('recipient_user_id', user.id)
              .eq('is_read', false),
          ]);

          if (notificationsResult.error) throw notificationsResult.error;
          if (unreadResult.error) throw unreadResult.error;

          setNotifications(
            (notificationsResult.data ?? []) as AppNotification[],
          );

          setAdminReadIds(new Set());
          setUnreadCount(unreadResult.count ?? 0);
        }
      } catch {
        setError('تعذر تحميل الإشعارات.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user, isAdmin],
  );

  // Initial loading
  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  // Real-time notifications and read receipts
  useEffect(() => {
    if (!user) return;

    const supabase = getSupabaseClient();

    const channel = supabase
      .channel(`app-notifications-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'app_notifications',
        },
        () => {
          void loadNotifications(true);
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'app_notification_reads',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          void loadNotifications(true);
        },
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setError('التحديث اللحظي غير متاح حاليًا. يمكنك استخدام التحديث اليدوي.');
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, loadNotifications]);

  const isNotificationRead = (item: AppNotification) =>
    isAdmin ? adminReadIds.has(item.id) : item.is_read;

  // Mark one notification as read.
  const markAsRead = async (notificationId: string) => {
    if (!user) return;

    try {
      const supabase = getSupabaseClient();

      let result;

      if (isAdmin) {
        result = await (supabase as any)
          .from('app_notification_reads')
          .upsert(
            {
              notification_id: notificationId,
              user_id: user.id,
              read_at: new Date().toISOString(),
            },
            {
              onConflict: 'notification_id,user_id',
              ignoreDuplicates: true,
            },
          );
      } else {
        result = await (supabase as any)
          .from('app_notifications')
          .update({
            is_read: true,
            read_at: new Date().toISOString(),
          })
          .eq('id', notificationId)
          .eq('recipient_user_id', user.id);
      }

      if (result.error) throw result.error;

      await loadNotifications(true);
    } catch {
      setError('تعذر تحديث حالة الإشعار.');
    }
  };

  // Mark all notifications as read.
  const markAllAsRead = async () => {
    if (!user || unreadCount === 0 || busy) return;

    setBusy(true);
    setError(null);

    try {
      const supabase = getSupabaseClient();

      if (isAdmin) {
        const { data: allNotifications, error: listError } =
          await (supabase as any)
            .from('app_notifications')
            .select('id')
            .eq('audience', 'ADMIN');

        if (listError) throw listError;

        const ids = (allNotifications ?? []).map(
          (item: { id: string }) => item.id,
        );

        if (ids.length > 0) {
          const { data: receipts, error: receiptsError } =
            await (supabase as any)
              .from('app_notification_reads')
              .select('notification_id')
              .eq('user_id', user.id)
              .in('notification_id', ids);

          if (receiptsError) throw receiptsError;

          const existing = new Set(
            (receipts ?? []).map(
              (item: { notification_id: string }) =>
                item.notification_id,
            ),
          );

          const unreadIds = ids.filter(
            (id: string) => !existing.has(id),
          );

          if (unreadIds.length > 0) {
            const { error: insertError } = await (supabase as any)
              .from('app_notification_reads')
              .upsert(
                unreadIds.map((id: string) => ({
                  notification_id: id,
                  user_id: user.id,
                  read_at: new Date().toISOString(),
                })),
                {
                  onConflict: 'notification_id,user_id',
                  ignoreDuplicates: true,
                },
              );

            if (insertError) throw insertError;
          }
        }
      } else {
        const { error: updateError } = await (supabase as any)
          .from('app_notifications')
          .update({
            is_read: true,
            read_at: new Date().toISOString(),
          })
          .eq('audience', 'USER')
          .eq('recipient_user_id', user.id)
          .eq('is_read', false);

        if (updateError) throw updateError;
      }

      await loadNotifications(true);
    } catch {
      setError('تعذر تحديد جميع الإشعارات كمقروءة.');
    } finally {
      setBusy(false);
    }
  };

  // Open notification and navigate to its destination.
  const handleNotificationClick = async (item: AppNotification) => {
    await markAsRead(item.id);

    setOpen(false);

    navigate(item.href || (isAdmin ? '/admin' : '/account'));
  };

  if (!user) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((previous) => !previous);
          if (!open) void loadNotifications(true);
        }}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] text-[#2F3B31] transition hover:bg-[#EFE9DF]"
        aria-label={`الإشعارات، ${unreadCount} غير مقروء`}
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" />

        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#9B3B3B] px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute left-0 top-full z-[70] mt-3 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] shadow-xl"
          dir="rtl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#E2D9C8] bg-[#F4EFE6] px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-[#232B24]">
                الإشعارات
              </h3>

              <p className="mt-0.5 text-[10px] text-[#646D65]">
                {isAdmin ? 'إشعارات الإدارة' : 'إشعارات حسابك'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void markAllAsRead()}
              disabled={unreadCount === 0 || busy}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#4A5D4E] disabled:opacity-40"
            >
              <CheckCheck className="h-4 w-4" />
              قراءة الكل
            </button>
          </div>

          {error && (
            <div className="border-b border-[#E2D9C8] px-4 py-2 text-xs text-[#9B3B3B]">
              {error}
            </div>
          )}

          <div className="max-h-[65vh] overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center text-xs text-[#646D65]">
                جارٍ تحميل الإشعارات...
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center">
                <Bell className="mx-auto h-8 w-8 text-[#A7AEA7]" />

                <p className="mt-3 text-sm font-semibold text-[#232B24]">
                  لا توجد إشعارات
                </p>

                <p className="mt-1 text-xs text-[#646D65]">
                  ستظهر هنا التنبيهات الجديدة تلقائيًا.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const read = isNotificationRead(item);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleNotificationClick(item)}
                    className={`block w-full border-b border-[#E2D9C8] px-4 py-3 text-right transition hover:bg-[#EFE9DF] ${
                      read ? 'bg-[#FAF7F2]' : 'bg-[#EEF2EA]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          read ? 'bg-transparent' : 'bg-[#5F7464]'
                        }`}
                      />

                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#232B24]">
                          {item.title}
                        </p>

                        {item.body && (
                          <p className="mt-1 text-xs leading-6 text-[#646D65]">
                            {item.body}
                          </p>
                        )}

                        <p className="mt-2 text-[10px] text-[#858B84]">
                          {formatDubaiDateTime(item.created_at)}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="border-t border-[#E2D9C8] bg-[#F4EFE6] px-4 py-2 text-center text-[10px] text-[#646D65]">
            {unreadCount} إشعار غير مقروء
          </div>
        </div>
      )}
    </div>
  );
};
