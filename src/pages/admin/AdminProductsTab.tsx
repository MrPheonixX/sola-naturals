import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Star, Trash2, Upload } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { Spinner } from '../../components/ui/Spinner';
import { createSafeSlug } from '../../lib/constants';
import { getProductImageUrl, getSupabaseClient } from '../../lib/supabase';
import { formatAed } from '../../lib/uae';
import type { Category, Product, ProductImage } from '../../types/database';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

export const AdminProductsTab: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [price, setPrice] = useState('0');
  const [stockQty, setStockQty] = useState('0');
  const [shortDesc, setShortDesc] = useState('');
  const [description, setDescription] = useState('');
  const [published, setPublished] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [saving, setSaving] = useState(false);

  // Images for currently edited product
  const [productImages, setProductImages] = useState<ProductImage[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabaseClient();
    const [prodRes, catRes] = await Promise.all([
      supabase
        .from('products')
        .select('*, category:categories(*), product_images(*)')
        .order('created_at', { ascending: false }),
      supabase.from('categories').select('*').order('sort', { ascending: true }),
    ]);
    if (prodRes.error) {
      setMsg({ tone: 'error', text: 'تعذر تحميل المنتجات.' });
    } else {
      setProducts((prodRes.data as Product[]) ?? []);
    }
    setCategories((catRes.data as Category[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const startNew = () => {
    setEditingId(null);
    setName('');
    setSlug('');
    setCategoryId('');
    setPrice('0');
    setStockQty('0');
    setShortDesc('');
    setDescription('');
    setPublished(true);
    setFeatured(false);
    setProductImages([]);
    setShowForm(true);
  };

  const startEdit = (product: Product) => {
    setEditingId(product.id);
    setName(product.name);
    setSlug(product.slug);
    setCategoryId(product.category_id ?? '');
    setPrice(String(product.price));
    setStockQty(String(product.stock_quantity));
    setShortDesc(product.short_description);
    setDescription(product.description);
    setPublished(product.published);
    setFeatured(product.featured);
    setProductImages(
      [...(product.product_images ?? [])].sort((a, b) => a.sort - b.sort),
    );
    setShowForm(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const numericPrice = Number(price);
    const numericStock = Math.floor(Number(stockQty));

    if (name.trim().length < 2) {
      setMsg({ tone: 'error', text: 'اسم المنتج يجب أن يكون حرفين على الأقل.' });
      return;
    }
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      setMsg({ tone: 'error', text: 'يرجى إدخال سعر صحيح بالدرهم الإماراتي.' });
      return;
    }
    if (Number.isNaN(numericStock) || numericStock < 0) {
      setMsg({ tone: 'error', text: 'كمية المخزون يجب أن تكون صفراً أو أكثر.' });
      return;
    }

    const finalSlug = createSafeSlug(slug || name);
    setSaving(true);
    const supabase = getSupabaseClient();

    const payload = {
      name: name.trim(),
      slug: finalSlug,
      category_id: categoryId || null,
      price: Number(numericPrice.toFixed(2)),
      currency: 'AED' as const,
      stock_quantity: numericStock,
      in_stock: numericStock > 0,
      short_description: shortDesc.trim(),
      description: description.trim(),
      published,
      featured,
    };

    if (editingId) {
      const { error } = await supabase.from('products').update(payload).eq('id', editingId);
      setSaving(false);
      if (error) {
        setMsg({ tone: 'error', text: 'تعذر تحديث المنتج. تأكد من عدم تكرار الرابط (slug).' });
      } else {
        setMsg({ tone: 'success', text: 'تم تحديث المنتج بنجاح.' });
        await loadData();
      }
    } else {
      const { data, error } = await supabase
        .from('products')
        .insert(payload)
        .select('id')
        .single();
      setSaving(false);
      if (error || !data) {
        setMsg({ tone: 'error', text: 'تعذر إنشاء المنتج. تأكد من تفرد الرابط (slug).' });
      } else {
        setEditingId(data.id);
        setMsg({
          tone: 'success',
          text: 'تم إنشاء المنتج بنجاح. يمكنك الآن رفع صور المنتج أدناه.',
        });
        await loadData();
      }
    }
  };

  const handleUploadImages = async (files: FileList | null) => {
    if (!files || files.length === 0 || !editingId) return;
    setMsg(null);
    setUploadingImages(true);
    const supabase = getSupabaseClient();

    let nextSort = productImages.length;
    for (const file of Array.from(files)) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type) || file.size > 5 * 1024 * 1024) {
        setMsg({
          tone: 'error',
          text: `الملف ${file.name} غير مدعوم أو يتجاوز 5MB (JPG/PNG/WebP/AVIF فقط).`,
        });
        continue;
      }
      const ext = file.type.split('/')[1] === 'jpeg' ? 'jpg' : file.type.split('/')[1];
      const path = `${editingId}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('product-images')
        .upload(path, file, { contentType: file.type });

      if (upErr) {
        setMsg({ tone: 'error', text: `تعذر رفع الصورة ${file.name}.` });
        continue;
      }

      const { data: insertedImg } = await supabase
        .from('product_images')
        .insert({
          product_id: editingId,
          storage_path: path,
          sort: nextSort,
          is_cover: productImages.length === 0 && nextSort === 0,
        })
        .select('*')
        .single();

      if (insertedImg) {
        setProductImages((prev) => [...prev, insertedImg as ProductImage]);
      }
      nextSort++;
    }

    setUploadingImages(false);
    await loadData();
  };

  const handleSetCover = async (imgId: string) => {
    if (!editingId) return;
    const supabase = getSupabaseClient();
    await supabase.from('product_images').update({ is_cover: false }).eq('product_id', editingId);
    await supabase.from('product_images').update({ is_cover: true }).eq('id', imgId);
    setProductImages((prev) => prev.map((img) => ({ ...img, is_cover: img.id === imgId })));
    await loadData();
  };

  const handleMoveImage = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= productImages.length) return;
    const reordered = [...productImages];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    setProductImages(reordered);
    const supabase = getSupabaseClient();
    await Promise.all(
      reordered.map((img, idx) =>
        supabase.from('product_images').update({ sort: idx }).eq('id', img.id),
      ),
    );
    await loadData();
  };

  const handleDeleteImage = async (img: ProductImage) => {
    const supabase = getSupabaseClient();
    await supabase.storage.from('product-images').remove([img.storage_path]);
    await supabase.from('product_images').delete().eq('id', img.id);
    setProductImages((prev) => prev.filter((x) => x.id !== img.id));
    await loadData();
  };

  const handleTogglePublished = async (product: Product) => {
    const supabase = getSupabaseClient();
    await supabase
      .from('products')
      .update({ published: !product.published })
      .eq('id', product.id);
    await loadData();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const supabase = getSupabaseClient();
    const paths = (deleteTarget.product_images ?? []).map((i) => i.storage_path);
    if (paths.length > 0) {
      await supabase.storage.from('product-images').remove(paths);
    }
    const { error } = await supabase.from('products').delete().eq('id', deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (error) {
      setMsg({ tone: 'error', text: 'تعذر حذف المنتج.' });
    } else {
      setMsg({
        tone: 'success',
        text: 'تم حذف المنتج مع الحفاظ الكامل على سجلات الطلبات التاريخية.',
      });
      await loadData();
    }
  };

  const filtered = products.filter((p) =>
    p.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#232B24]">إدارة المنتجات</h2>
          <p className="text-xs text-[#646D65]">
            أي تعديل أو نشر يظهر فوراً في المتجر دون الحاجة لإعادة بناء الواجهة.
          </p>
        </div>
        <Button onClick={startNew}>
          <Plus className="h-4 w-4" />
          <span>إضافة منتج جديد</span>
        </Button>
      </div>

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      {showForm && (
        <div className="rounded-2xl border border-[#5F7464]/40 bg-[#FAF7F2] p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-[#232B24]">
              {editingId ? 'تعديل المنتج' : 'إضافة منتج جديد'}
            </h3>
            <Button variant="ghost" size="sm" onClick={() => setShowForm(false)}>
              إغلاق
            </Button>
          </div>

          <form onSubmit={handleSaveProduct} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">اسم المنتج *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  الرابط المختصر (Slug — أحرف إنجليزية وأرقام وشرطات)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="natural-argan-oil"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">القسم</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                >
                  <option value="">بدون قسم</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">السعر (AED) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  dir="ltr"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">كمية المخزون *</label>
                <input
                  type="number"
                  min="0"
                  required
                  dir="ltr"
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">وصف مختصر</label>
              <input
                type="text"
                value={shortDesc}
                onChange={(e) => setShortDesc(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">الوصف التفصيلي</label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-6 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="h-4 w-4 accent-[#2F3B31]"
                />
                <span>منشور في المتجر العام</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="h-4 w-4 accent-[#2F3B31]"
                />
                <span>منتج مميز في الرئيسية</span>
              </label>
            </div>

            <Button type="submit" loading={saving}>
              {editingId ? 'حفظ التعديلات' : 'إنشاء المنتج'}
            </Button>
          </form>

          {editingId && (
            <div className="border-t border-[#E2D9C8] pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="text-sm font-bold text-[#232B24]">صور المنتج</h4>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#5F7464] px-4 py-2 text-xs font-semibold text-[#FAF7F2] hover:bg-[#4A5D4E]">
                  <Upload className="h-4 w-4" />
                  <span>{uploadingImages ? 'جارٍ الرفع...' : 'رفع صور جديدة'}</span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    className="hidden"
                    disabled={uploadingImages}
                    onChange={(e) => handleUploadImages(e.target.files)}
                  />
                </label>
              </div>

              {productImages.length === 0 ? (
                <p className="text-xs text-[#646D65]">لا توجد صور مرفوعة لهذا المنتج بعد.</p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-3 md:grid-cols-4">
                  {productImages.map((img, idx) => {
                    const url = getProductImageUrl(img.storage_path);
                    return (
                      <div
                        key={img.id}
                        className="rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/50 p-2 space-y-2"
                      >
                        <div className="aspect-square overflow-hidden rounded-lg bg-[#EFE9DF]">
                          {url && (
                            <img src={url} alt="" className="h-full w-full object-cover" />
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => handleSetCover(img.id)}
                            title="تعيين كصورة رئيسية"
                            className={`rounded-lg px-2 py-1 text-xs cursor-pointer ${
                              img.is_cover
                                ? 'bg-[#2F3B31] text-[#FAF7F2]'
                                : 'bg-[#FAF7F2] text-[#646D65] hover:bg-[#E2D9C8]'
                            }`}
                          >
                            <Star className="inline h-3.5 w-3.5" />{' '}
                            {img.is_cover ? 'رئيسية' : 'غلاف'}
                          </button>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleMoveImage(idx, -1)}
                              disabled={idx === 0}
                              className="rounded p-1 hover:bg-[#E2D9C8] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveImage(idx, 1)}
                              disabled={idx === productImages.length - 1}
                              className="rounded p-1 hover:bg-[#E2D9C8] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteImage(img)}
                              className="rounded p-1 text-[#9B3B3B] hover:bg-[#9B3B3B]/10 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="ابحث في المنتجات..."
        className="w-full max-w-sm rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] px-3.5 py-2 text-sm"
      />

      {loading ? (
        <Spinner />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2]">
          <table className="w-full text-right text-sm">
            <thead className="border-b border-[#E2D9C8] bg-[#F4EFE6]/70 text-xs text-[#646D65]">
              <tr>
                <th className="p-3.5">المنتج</th>
                <th className="p-3.5">القسم</th>
                <th className="p-3.5">السعر (AED)</th>
                <th className="p-3.5">المخزون</th>
                <th className="p-3.5">الحالة</th>
                <th className="p-3.5">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2D9C8]">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-[#F4EFE6]/40">
                  <td className="p-3.5 font-semibold text-[#232B24]">{p.name}</td>
                  <td className="p-3.5 text-[#646D65]">{p.category?.name || '—'}</td>
                  <td className="p-3.5 font-bold text-[#2F3B31]">{formatAed(p.price)}</td>
                  <td className="p-3.5">{p.stock_quantity}</td>
                  <td className="p-3.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        p.published
                          ? 'bg-[#2F6B48]/15 text-[#235237]'
                          : 'bg-[#646D65]/15 text-[#646D65]'
                      }`}
                    >
                      {p.published ? 'منشور' : 'مخفي'}
                    </span>
                  </td>
                  <td className="p-3.5">
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => startEdit(p)}>
                        تعديل
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleTogglePublished(p)}
                      >
                        {p.published ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteTarget(p)}
                        className="text-[#9B3B3B]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-sm text-[#646D65]">
                    لا توجد منتجات مسجلة.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف المنتج"
        message={`هل أنت متأكد من حذف "${deleteTarget?.name}"؟ لن تتأثر الطلبات التاريخية السابقة بهذا الحذف.`}
        confirmLabel="حذف المنتج"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
