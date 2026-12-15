import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { getSupabaseClient } from '../../lib/supabase';
import { formatAed, getEmirateArabicLabel, UAE_EMIRATES } from '../../lib/uae';
import type { AdminRole, ShippingZone, UaeEmirate } from '../../types/database';

export const AdminShippingTab: React.FC<{ role: AdminRole }> = ({ role }) => {
  const isOwner = role === 'OWNER';
  const [zones, setZones] = useState<ShippingZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [emirate, setEmirate] = useState<UaeEmirate>('Dubai');
  const [city, setCity] = useState('');
  const [area, setArea] = useState('');
  const [fee, setFee] = useState('');
  const [estimatedDays, setEstimatedDays] = useState('1-3 أيام عمل');
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadZones = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('shipping_zones')
      .select('*')
      .order('emirate', { ascending: true });
    if (error) {
      setMsg({ tone: 'error', text: 'تعذر تحميل مناطق الشحن.' });
    } else {
      setZones((data as ShippingZone[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadZones();
  }, [loadZones]);

  const handleAddZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setMsg(null);
    const numFee = Number(fee);
    if (Number.isNaN(numFee) || numFee < 0) {
      setMsg({ tone: 'error', text: 'يرجى إدخال رسوم شحن صالحة بالدرهم الإماراتي (AED).' });
      return;
    }

    setSaving(true);
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('shipping_zones').insert({
      emirate,
      city: city.trim() || null,
      area: area.trim() || null,
      shipping_fee: Number(numFee.toFixed(2)),
      currency: 'AED',
      estimated_days: estimatedDays.trim() || '1-3 أيام عمل',
      enabled,
    });
    setSaving(false);

    if (error) {
      setMsg({ tone: 'error', text: 'تعذر إضافة قاعدة الشحن. تأكد من عدم تكرار المنطقة.' });
    } else {
      setCity('');
      setArea('');
      setFee('');
      setMsg({ tone: 'success', text: 'تمت إضافة قاعدة الشحن الإماراتية بنجاح.' });
      await loadZones();
    }
  };

  const handleToggle = async (z: ShippingZone) => {
    if (!isOwner) return;
    const supabase = getSupabaseClient();
    await supabase.from('shipping_zones').update({ enabled: !z.enabled }).eq('id', z.id);
    await loadZones();
  };

  const handleDelete = async (id: string) => {
    if (!isOwner) return;
    const supabase = getSupabaseClient();
    await supabase.from('shipping_zones').delete().eq('id', id);
    await loadZones();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#232B24]">إعدادات الشحن والتوصيل (الإمارات)</h2>
        <p className="text-xs text-[#646D65]">
          يتم تطبيق أكثر قاعدة تحديداً (منطقة ثم مدينة ثم الإمارة بالكامل) بالدرهم الإماراتي (AED).
        </p>
      </div>

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      {!isOwner ? (
        <Alert tone="warning">تعديل تسعيرات ومناطق الشحن متاح للمالك (OWNER) فقط.</Alert>
      ) : (
        <form
          onSubmit={handleAddZone}
          className="space-y-4 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6"
        >
          <h3 className="text-base font-bold">إضافة قاعدة شحن جديدة (AED)</h3>
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">الإمارة *</label>
              <select
                value={emirate}
                onChange={(e) => setEmirate(e.target.value as UaeEmirate)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              >
                {UAE_EMIRATES.map((em) => (
                  <option key={em.value} value={em.value}>
                    {em.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">المدينة (اختياري)</label>
              <input
                type="text"
                placeholder="اتركه فارغاً لكامل الإمارة"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">المنطقة (اختياري)</label>
              <input
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">رسوم الشحن (AED) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                dir="ltr"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">مدة التوصيل المتوقعة</label>
              <input
                type="text"
                value={estimatedDays}
                onChange={(e) => setEstimatedDays(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-sm cursor-pointer pb-2">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#2F3B31]"
                />
                <span>مفعلة للعملاء</span>
              </label>
            </div>
          </div>

          <Button type="submit" loading={saving}>
            <Plus className="h-4 w-4" />
            <span>إضافة قاعدة الشحن</span>
          </Button>
        </form>
      )}

      {loading ? (
        <Spinner />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2]">
          <table className="w-full text-right text-sm">
            <thead className="border-b border-[#E2D9C8] bg-[#F4EFE6]/70 text-xs text-[#646D65]">
              <tr>
                <th className="p-3.5">الإمارة</th>
                <th className="p-3.5">المدينة</th>
                <th className="p-3.5">المنطقة</th>
                <th className="p-3.5">الرسوم (AED)</th>
                <th className="p-3.5">المدة</th>
                <th className="p-3.5">الحالة</th>
                {isOwner && <th className="p-3.5">الإجراءات</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2D9C8]">
              {zones.map((z) => (
                <tr key={z.id}>
                  <td className="p-3.5 font-semibold">{getEmirateArabicLabel(z.emirate)}</td>
                  <td className="p-3.5">{z.city || 'كامل الإمارة'}</td>
                  <td className="p-3.5">{z.area || '—'}</td>
                  <td className="p-3.5 font-bold text-[#2F3B31]">{formatAed(z.shipping_fee)}</td>
                  <td className="p-3.5 text-xs text-[#646D65]">{z.estimated_days}</td>
                  <td className="p-3.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs ${
                        z.enabled
                          ? 'bg-[#2F6B48]/15 text-[#235237]'
                          : 'bg-[#646D65]/15 text-[#646D65]'
                      }`}
                    >
                      {z.enabled ? 'مفعلة' : 'معطلة'}
                    </span>
                  </td>
                  {isOwner && (
                    <td className="p-3.5 flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => handleToggle(z)}>
                        {z.enabled ? 'تعطيل' : 'تفعيل'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-[#9B3B3B]"
                        onClick={() => handleDelete(z.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
              {zones.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[#646D65]">
                    لا توجد قواعد شحن مضافة بعد. أضف تسعيرات التوصيل للإمارات لتفعيل إتمام الطلبات.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
