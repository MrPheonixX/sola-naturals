import React, { useEffect, useState } from 'react';
import { Alert } from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import { getSupabaseClient } from '../../lib/supabase';
import { formatDubaiDateTime } from '../../lib/uae';
import type { CustomerProfile } from '../../types/database';

interface ContactMsg {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

export const AdminCustomersTab: React.FC = () => {
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [messages, setMessages] = useState<ContactMsg[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const supabase = getSupabaseClient();
      const [custRes, msgRes] = await Promise.all([
        supabase.from('customer_profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('contact_messages').select('*').order('created_at', { ascending: false }),
      ]);
      if (custRes.error || msgRes.error) {
        setError('تعذر تحميل بيانات العملاء والرسائل.');
      } else {
        setCustomers((custRes.data as CustomerProfile[]) ?? []);
        setMessages((msgRes.data as ContactMsg[]) ?? []);
      }
      setLoading(false);
    };
    void load();
  }, []);

  const filtered = customers.filter(
    (c) =>
      c.full_name.toLowerCase().includes(search.trim().toLowerCase()) ||
      c.phone.includes(search.trim()),
  );

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-bold text-[#232B24]">العملاء المسجلون</h2>
        <p className="text-xs text-[#646D65]">
          بيانات العملاء المصرح للمدراء بعرضها داخل دولة الإمارات.
        </p>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="بحث بالاسم أو رقم الهاتف (+971)..."
        className="w-full max-w-sm rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] px-3.5 py-2 text-sm"
      />

      {loading ? (
        <Spinner />
      ) : (
        <>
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
                {filtered.map((c) => (
                  <tr key={c.user_id}>
                    <td className="p-3.5 font-semibold">{c.full_name || '—'}</td>
                    <td className="p-3.5 text-xs" dir="ltr">
                      {c.phone || '—'}
                    </td>
                    <td className="p-3.5 text-xs text-[#646D65]">
                      {formatDubaiDateTime(c.created_at)}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={3} className="p-8 text-center text-[#646D65]">
                      لا يوجد عملاء مسجلون.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="space-y-4">
            <h3 className="text-lg font-bold text-[#232B24]">رسائل نموذج التواصل</h3>
            {messages.length === 0 ? (
              <p className="text-sm text-[#646D65]">لا توجد رسائل تواصل واردة.</p>
            ) : (
              <div className="space-y-3">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#232B24]">
                        {m.subject} — {m.name}
                      </span>
                      <span className="text-xs text-[#646D65]">
                        {formatDubaiDateTime(m.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#5F7464]" dir="ltr">
                      {m.email} {m.phone ? `• ${m.phone}` : ''}
                    </p>
                    <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#646D65]">
                      {m.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
