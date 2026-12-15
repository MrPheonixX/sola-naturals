import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { Spinner } from '../../components/ui/Spinner';
import { createSafeSlug } from '../../lib/constants';
import { getSupabaseClient } from '../../lib/supabase';
import type { Category } from '../../types/database';

export const AdminCategoriesTab: React.FC = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [sort, setSort] = useState('0');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .order('sort', { ascending: true });
    if (error) {
      setMsg({ tone: 'error', text: 'تعذر تحميل الأقسام.' });
    } else {
      setCategories((data as Category[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setSlug('');
    setDescription('');
    setSort('0');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const finalSlug = createSafeSlug(slug || name);
    setSaving(true);
    const supabase = getSupabaseClient();

    const payload = {
      name: name.trim(),
      slug: finalSlug,
      description: description.trim(),
      sort: Number(sort) || 0,
    };

    const { error } = editingId
      ? await supabase.from('categories').update(payload).eq('id', editingId)
      : await supabase.from('categories').insert(payload);

    setSaving(false);
    if (error) {
      setMsg({ tone: 'error', text: 'تعذر حفظ القسم. تأكد من تفرد الرابط (slug).' });
    } else {
      setMsg({ tone: 'success', text: 'تم حفظ القسم بنجاح.' });
      resetForm();
      await loadCategories();
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('categories').delete().eq('id', deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (error) {
      setMsg({ tone: 'error', text: 'تعذر حذف القسم.' });
    } else {
      setMsg({ tone: 'success', text: 'تم حذف القسم بنجاح.' });
      await loadCategories();
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-[#232B24]">إدارة الأقسام</h2>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6"
      >
        <h3 className="text-base font-bold">{editingId ? 'تعديل قسم' : 'إضافة قسم جديد'}</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">اسم القسم *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">الرابط المختصر (Slug)</label>
            <input
              type="text"
              dir="ltr"
              placeholder="skincare"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">الترتيب</label>
            <input
              type="number"
              dir="ltr"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold">وصف القسم</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit" loading={saving}>
            <Plus className="h-4 w-4" />
            <span>{editingId ? 'حفظ التعديلات' : 'إضافة القسم'}</span>
          </Button>
          {editingId && (
            <Button type="button" variant="outline" onClick={resetForm}>
              إلغاء
            </Button>
          )}
        </div>
      </form>

      {loading ? (
        <Spinner />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2]">
          <table className="w-full text-right text-sm">
            <thead className="border-b border-[#E2D9C8] bg-[#F4EFE6]/70 text-xs text-[#646D65]">
              <tr>
                <th className="p-3.5">الاسم</th>
                <th className="p-3.5">Slug</th>
                <th className="p-3.5">الترتيب</th>
                <th className="p-3.5">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2D9C8]">
              {categories.map((cat) => (
                <tr key={cat.id}>
                  <td className="p-3.5 font-semibold">{cat.name}</td>
                  <td className="p-3.5 text-xs text-[#646D65]" dir="ltr">
                    {cat.slug}
                  </td>
                  <td className="p-3.5">{cat.sort}</td>
                  <td className="p-3.5 flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingId(cat.id);
                        setName(cat.name);
                        setSlug(cat.slug);
                        setDescription(cat.description);
                        setSort(String(cat.sort));
                      }}
                    >
                      تعديل
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-[#9B3B3B]"
                      onClick={() => setDeleteTarget(cat)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
              {categories.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-[#646D65]">
                    لا توجد أقسام مضافة بعد.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف القسم"
        message={`هل تريد حذف القسم "${deleteTarget?.name}"؟`}
        danger
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
