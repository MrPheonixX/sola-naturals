import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Filter, Search } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { ProductCard } from '../../components/ui/ProductCard';
import { Spinner } from '../../components/ui/Spinner';
import { hasSupabaseConfig } from '../../lib/env';
import { getSupabaseClient } from '../../lib/supabase';
import type { Category, Product } from '../../types/database';

const PAGE_SIZE = 12;

export const CatalogPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const [queryText, setQueryText] = useState(searchParams.get('q') ?? '');
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') ?? '');
  const [minPrice, setMinPrice] = useState(searchParams.get('min') ?? '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('max') ?? '');
  const [inStockOnly, setInStockOnly] = useState(searchParams.get('stock') === '1');
  const [sortBy, setSortBy] = useState(searchParams.get('sort') ?? 'newest');
  const [page, setPage] = useState(Math.max(1, Number(searchParams.get('page') ?? 1)));

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const qParam = searchParams.get('q') ?? '';
    const catParam = searchParams.get('category') ?? '';
    setQueryText(qParam);
    setSelectedCategory(catParam);
  }, [searchParams]);

  useEffect(() => {
    if (!hasSupabaseConfig()) return;
    const supabase = getSupabaseClient();
    supabase
      .from('categories')
      .select('*')
      .order('sort', { ascending: true })
      .then(({ data }) => {
        if (data) setCategories(data as Category[]);
      });
  }, []);

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      if (!hasSupabaseConfig()) {
        setError('تعذر الاتصال بقاعدة البيانات بسبب نقص إعدادات البيئة.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const supabase = getSupabaseClient();
        let req = supabase
          .from('products')
          .select('*, category:categories(*), product_images(*)', { count: 'exact' })
          .eq('published', true);

        const qTrimmed = queryText.trim();
        if (qTrimmed) {
          req = req.or(`name.ilike.%${qTrimmed}%,short_description.ilike.%${qTrimmed}%`);
        }

        if (selectedCategory) {
          const matchedCat = categories.find((c) => c.slug === selectedCategory);
          if (matchedCat) {
            req = req.eq('category_id', matchedCat.id);
          } else {
            // Wait until categories resolve or lookup by slug
            const { data: catRow } = await supabase
              .from('categories')
              .select('id')
              .eq('slug', selectedCategory)
              .maybeSingle();
            if (catRow) {
              req = req.eq('category_id', catRow.id);
            }
          }
        }

        if (minPrice !== '' && !Number.isNaN(Number(minPrice))) {
          req = req.gte('price', Number(minPrice));
        }
        if (maxPrice !== '' && !Number.isNaN(Number(maxPrice))) {
          req = req.lte('price', Number(maxPrice));
        }
        if (inStockOnly) {
          req = req.eq('in_stock', true).gt('stock_quantity', 0);
        }

        switch (sortBy) {
          case 'price_asc':
            req = req.order('price', { ascending: true });
            break;
          case 'price_desc':
            req = req.order('price', { ascending: false });
            break;
          case 'name_asc':
            req = req.order('name', { ascending: true });
            break;
          default:
            req = req.order('created_at', { ascending: false });
        }

        const from = (page - 1) * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;
        req = req.range(from, to);

        const { data, count, error: fetchErr } = await req;
        if (!active) return;

        if (fetchErr) {
          setError('تعذر تحميل المنتجات من قاعدة البيانات. يرجى المحاولة مجدداً.');
        } else {
          setProducts((data as Product[]) ?? []);
          setTotalCount(count ?? 0);
        }
      } catch {
        if (active) {
          setError('تعذر الاتصال بخادم المتجر.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadCatalog();
    return () => {
      active = false;
    };
  }, [categories, inStockOnly, maxPrice, minPrice, page, queryText, selectedCategory, sortBy]);

  const applyFiltersToUrl = (nextPage = 1) => {
    const next = new URLSearchParams();
    if (queryText.trim()) next.set('q', queryText.trim());
    if (selectedCategory) next.set('category', selectedCategory);
    if (minPrice) next.set('min', minPrice);
    if (maxPrice) next.set('max', maxPrice);
    if (inStockOnly) next.set('stock', '1');
    if (sortBy !== 'newest') next.set('sort', sortBy);
    if (nextPage > 1) next.set('page', String(nextPage));
    setSearchParams(next);
    setPage(nextPage);
  };

  const resetFilters = () => {
    setQueryText('');
    setSelectedCategory('');
    setMinPrice('');
    setMaxPrice('');
    setInStockOnly(false);
    setSortBy('newest');
    setPage(1);
    setSearchParams({});
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="sola-container py-10">
      <PageMeta
        title="كتالوج المنتجات"
        description="تصفح جميع منتجات Sola Naturals الطبيعية وأسلوب الحياة بالدرهم الإماراتي (AED)."
      />

      {toast && (
        <div className="fixed bottom-5 left-5 z-50 rounded-xl bg-[#2F3B31] px-4 py-3 text-sm text-[#FAF7F2] shadow-lg">
          {toast}
        </div>
      )}

      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-[#E2D9C8] pb-6 md:flex-row md:items-end">
        <div>
          <h1 className="text-3xl font-bold text-[#232B24]">كتالوج المنتجات</h1>
          <p className="mt-1.5 text-sm text-[#646D65]">
            جميع الأسعار بالدرهم الإماراتي (AED) شاملة التحديث الفوري للمخزون
          </p>
        </div>
        <div className="text-sm text-[#5F7464] font-medium">
          {!loading && !error ? `عدد النتائج: ${totalCount}` : ''}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="mb-8 rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/60 p-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#2F3B31]">
          <Filter className="h-4 w-4" />
          <span>البحث والتصفية</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs font-medium text-[#646D65]">بحث</label>
            <div className="relative">
              <input
                type="search"
                value={queryText}
                onChange={(e) => {
                  setQueryText(e.target.value);
                  setPage(1);
                }}
                placeholder="اسم المنتج أو الوصف..."
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] py-2 pr-9 pl-3 text-sm focus:border-[#5F7464] focus:outline-none"
              />
              <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#646D65]" />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#646D65]">القسم</label>
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#5F7464] focus:outline-none"
            >
              <option value="">جميع الأقسام</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#646D65]">من (AED)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  setPage(1);
                }}
                placeholder="0"
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#5F7464] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#646D65]">إلى (AED)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPage(1);
                }}
                placeholder="1000"
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#5F7464] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#646D65]">الترتيب</label>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#5F7464] focus:outline-none"
            >
              <option value="newest">الأحدث</option>
              <option value="price_asc">السعر: من الأقل للأعلى</option>
              <option value="price_desc">السعر: من الأعلى للأقل</option>
              <option value="name_asc">الاسم: أ - ي</option>
            </select>
          </div>

          <div className="flex flex-col justify-end gap-2">
            <label className="flex items-center gap-2 text-xs font-medium text-[#232B24] cursor-pointer">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => {
                  setInStockOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 rounded accent-[#2F3B31]"
              />
              <span>المتوفر فقط</span>
            </label>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={resetFilters} className="w-full">
                إعادة تعيين
              </Button>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <Alert tone="error" title="خطأ في الاتصال" className="mb-6">
          {error}
        </Alert>
      )}

      {loading ? (
        <Spinner label="جارٍ تحميل المنتجات..." />
      ) : !error && products.length === 0 ? (
        <div className="rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/50 p-12 text-center">
          <p className="text-lg font-bold text-[#232B24]">لا توجد منتجات مطابقة لخيارات البحث.</p>
          <p className="mt-2 text-sm text-[#646D65]">
            جرّب تعديل كلمات البحث أو إزالة بعض الفلاتر لعرض المزيد من المنتجات.
          </p>
          <Button variant="outline" onClick={resetFilters} className="mt-5">
            عرض جميع المنتجات
          </Button>
        </div>
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onAdded={(name) => {
                  setToast(`تمت إضافة "${name}" إلى السلة.`);
                  setTimeout(() => setToast(null), 3000);
                }}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => applyFiltersToUrl(page - 1)}
              >
                السابق
              </Button>
              <span className="px-3 text-sm text-[#646D65]">
                صفحة {page} من {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => applyFiltersToUrl(page + 1)}
              >
                التالي
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
