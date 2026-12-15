import React, { useCallback, useEffect, useState } from 'react';
import { ShieldPlus, Trash2 } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth } from '../../contexts/AuthContext';
import { invokeEdgeFunction } from '../../lib/supabase';
import { formatDubaiDateTime } from '../../lib/uae';
import type { AdminRole } from '../../types/database';

interface AdminUserRow {
  user_id: string;
  role: AdminRole;
  created_at: string;
  email: string | null;
  last_sign_in_at: string | null;
}

export const AdminUsersTab: React.FC<{ role: AdminRole }> = ({ role }) => {
  const { user } = useAuth();
  const isOwner = role === 'OWNER';

  const [admins, setAdmins] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [emailInput, setEmailInput] = useState('');
  const [uuidInput, setUuidInput] = useState('');
  const [newRole, setNewRole] = useState<AdminRole>('ADMIN');
  const [submitting, setSubmitting] = useState(false);

  const loadAdmins = useCallback(async () => {
    if (!isOwner) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await invokeEdgeFunction<{ admins: AdminUserRow[] }>(
      'admin-manage-admins',
      { action: 'list' },
    );
    if (error) {
      setMsg({ tone: 'error', text: error });
    } else {
      setAdmins(data?.admins ?? []);
    }
    setLoading(false);
  }, [isOwner]);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  if (!isOwner) {
    return (
      <Alert tone="warning" title="صلاحية مقيدة للمالك فقط">
        إدارة حسابات المدراء وتعيين الأدوار متاحة للمالك (OWNER) فقط.
      </Alert>
    );
  }

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (!emailInput.trim() && !uuidInput.trim()) {
      setMsg({ tone: 'error', text: 'يرجى إدخال البريد الإلكتروني أو معرف UUID الخاص بالمستخدم.' });
      return;
    }
    setSubmitting(true);
    const { error } = await invokeEdgeFunction('admin-manage-admins', {
      action: 'add',
      email: emailInput.trim() || undefined,
      user_id: uuidInput.trim() || undefined,
      role: newRole,
    });
    setSubmitting(false);
    if (error) {
      setMsg({ tone: 'error', text: error });
    } else {
      setEmailInput('');
      setUuidInput('');
      setMsg({ tone: 'success', text: 'تمت إضافة المدير بنجاح.' });
      await loadAdmins();
    }
  };

  const handleRoleChange = async (userId: string, nextRole: AdminRole) => {
    setMsg(null);
    const { error } = await invokeEdgeFunction('admin-manage-admins', {
      action: 'update_role',
      user_id: userId,
      role: nextRole,
    });
    if (error) {
      setMsg({ tone: 'error', text: error });
    } else {
      setMsg({ tone: 'success', text: 'تم تحديث دور المدير.' });
      await loadAdmins();
    }
  };

  const handleRemove = async (userId: string) => {
    setMsg(null);
    const { error } = await invokeEdgeFunction('admin-manage-admins', {
      action: 'remove',
      user_id: userId,
    });
    if (error) {
      setMsg({ tone: 'error', text: error });
    } else {
      setMsg({ tone: 'success', text: 'تمت إزالة صلاحية الإدارة.' });
      await loadAdmins();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#232B24]">إدارة المدراء (Multi-Admin)</h2>
        <p className="text-xs text-[#646D65]">
          يُدار المدراء عبر معرفات UUID الخاصة بحسابات Supabase Auth دون تخزين أي كلمات مرور.
        </p>
      </div>

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      <form
        onSubmit={handleAddAdmin}
        className="space-y-4 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6"
      >
        <h3 className="text-base font-bold">إضافة أو ترقية مدير</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">
              البريد الإلكتروني (دعوة أو ربط حساب موجود)
            </label>
            <input
              type="email"
              dir="ltr"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="manager@example.com"
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">أو معرف Supabase Auth UUID</label>
            <input
              type="text"
              dir="ltr"
              value={uuidInput}
              onChange={(e) => setUuidInput(e.target.value)}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-xs text-left font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">الدور</label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as AdminRole)}
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
            >
              <option value="ADMIN">ADMIN (إدارة تشغيلية)</option>
              <option value="OWNER">OWNER (تحكم كامل)</option>
            </select>
          </div>
        </div>
        <Button type="submit" loading={submitting}>
          <ShieldPlus className="h-4 w-4" />
          <span>منح الصلاحية</span>
        </Button>
      </form>

      {loading ? (
        <Spinner />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2]">
          <table className="w-full text-right text-xs sm:text-sm">
            <thead className="border-b border-[#E2D9C8] bg-[#F4EFE6]/70 text-xs text-[#646D65]">
              <tr>
                <th className="p-3.5">UUID</th>
                <th className="p-3.5">البريد (من Supabase Auth)</th>
                <th className="p-3.5">الدور</th>
                <th className="p-3.5">تاريخ الإضافة</th>
                <th className="p-3.5">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2D9C8]">
              {admins.map((adm) => (
                <tr key={adm.user_id}>
                  <td className="p-3.5 font-mono text-xs" dir="ltr">
                    {adm.user_id}
                  </td>
                  <td className="p-3.5 text-xs" dir="ltr">
                    {adm.email || '—'}
                  </td>
                  <td className="p-3.5">
                    <select
                      value={adm.role}
                      onChange={(e) => handleRoleChange(adm.user_id, e.target.value as AdminRole)}
                      className="rounded-lg border border-[#E2D9C8] bg-[#F4EFE6] px-2.5 py-1 text-xs font-semibold"
                    >
                      <option value="ADMIN">ADMIN</option>
                      <option value="OWNER">OWNER</option>
                    </select>
                  </td>
                  <td className="p-3.5 text-xs text-[#646D65]">
                    {formatDubaiDateTime(adm.created_at)}
                  </td>
                  <td className="p-3.5">
                    {adm.user_id !== user?.id && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-[#9B3B3B]"
                        onClick={() => handleRemove(adm.user_id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
