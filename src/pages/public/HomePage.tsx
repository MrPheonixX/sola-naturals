import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle,
  Leaf,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { ProductCard } from '../../components/ui/ProductCard';
import { Spinner } from '../../components/ui/Spinner';
import { useStoreSettings } from '../../contexts/StoreSettingsContext';
import { hasSupabaseConfig } from '../../lib/env';
import { getSupabaseClient } from '../../lib/supabase';
import type { Category, Product } from '../../types/database';

export const HomePage: React.FC = () => {
  const { settings, connectionError: settingsError } = useStoreSettings();

  const [categories, setCategories] = useState<Category[]>([]);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [newArrivals, setNewArrivals] = useState<Product[]>([]);
  const [bestSellers, setBestSellers] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const loadHomeData = async () => {
      if (!hasSupabaseConfig()) {
        setFetchError('تعذر الاتصال بقاعدة البيانات بسبب نقص إعدادات البيئة.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setFetchError(null);

      try {
        const supabase = getSupabaseClient();

        const [catRes, featRes, newRes, bestRes] = await Promise.all([
          supabase
            .from('categories')
            .select('*')
            .order('sort', { ascending: true })
            .limit(8),

          supabase
            .from('products')
            .select('*, category:categories(*), product_images(*)')
            .eq('published', true)
            .eq('featured', true)
            .order('sort', { ascending: true })
            .limit(4),

          supabase
            .from('products')
            .select('*, category:categories(*), product_images(*)')
            .eq('published', true)
            .order('created_at', { ascending: false })
            .limit(8),

          supabase.rpc('get_best_selling_products', {
            limit_count: 4,
          }),
        ]);

        if (!active) return;

        if (catRes.error || featRes.error || newRes.error) {
          setFetchError(
            'تعذر تحميل بيانات المتجر من قاعدة البيانات حالياً. يرجى تحديث الصفحة أو التحقق من الاتصال.',
          );
          setLoading(false);
          return;
        }

        setCategories((catRes.data as Category[]) ?? []);
        setFeaturedProducts((featRes.data as Product[]) ?? []);
        setNewArrivals((newRes.data as Product[]) ?? []);

        const bestIds = (
          (bestRes.data as Array<{ product_id: string }> | null) ?? []
        ).map((r) => r.product_id);

        if (bestIds.length > 0) {
          const { data: bestProds } = await supabase
            .from('products')
            .select('*, category:categories(*), product_images(*)')
            .eq('published', true)
            .in('id', bestIds);

          if (active && bestProds) {
            const byId = new Map(
              (bestProds as Product[]).map((p) => [p.id, p]),
            );

            setBestSellers(
              bestIds
                .map((id) => byId.get(id))
                .filter((p): p is Product => Boolean(p)),
            );
          }
        }
      } catch {
        if (active) {
          setFetchError('تعذر الاتصال بخادم المتجر في الوقت الحالي.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadHomeData();

    return () => {
      active = false;
    };
  }, []);

  const handleAdded = (name: string) => {
    setToast(`تمت إضافة "${name}" إلى سلة التسوق.`);
    setTimeout(() => setToast(null), 3000);
  };

  const heroTitle =
    settings?.public_content?.hero_title || 'نقاء الطبيعة في تفاصيل يومك';

  const heroSubtitle =
    settings?.public_content?.hero_subtitle ||
    'منتجات طبيعية ومنتجات أسلوب حياة مختارة بعناية لعملائنا في دولة الإمارات العربية المتحدة.';

  const activeError = fetchError || settingsError;

  return (
    <div className="home-page">
      <PageMeta
        title="الرئيسية"
        description={
          settings?.description ||
          'متجر Sola Naturals للمنتجات الطبيعية في الإمارات'
        }
      />

      {toast && (
        <div className="home-toast fixed bottom-5 left-5 z-50 rounded-xl bg-[#2F3B31] px-4 py-3 text-sm text-[#FAF7F2] shadow-lg">
          {toast}
        </div>
      )}

      {/* Hero Section */}

      <section className="home-hero relative overflow-hidden border-b border-[#E2D9C8] bg-[#EFE9DF]/65">
        <div className="sola-container grid items-center gap-10 py-14 md:grid-cols-12 md:py-20">
          <div className="md:col-span-7">
            <span className="home-hero-badge inline-flex items-center gap-2 rounded-full border border-[#5F7464]/30 bg-[#FAF7F2] px-4 py-1.5 text-xs font-semibold text-[#4A5D4E]">
              <Leaf className="h-3.5 w-3.5 text-[#B08D57]" />
              <span>الإمارات العربية المتحدة • Sola Naturals</span>
            </span>

            <h1 className="font-display mt-5 text-4xl leading-snug font-bold text-[#232B24] sm:text-5xl">
              {heroTitle}
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#646D65] sm:text-lg">
              {heroSubtitle}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to="/catalog">
                <Button size="lg">
                  <span>تصفح المنتجات</span>
                  <ArrowLeft className="h-4 w-4" />
                </Button>
              </Link>

              <Link to="/about">
                <Button size="lg" variant="outline">
                  قصة Sola Naturals
                </Button>
              </Link>
            </div>
          </div>

          <div className="md:col-span-5">
            <div className="home-hero-card relative overflow-hidden rounded-3xl border border-[#E2D9C8] bg-[#FAF7F2] p-8 shadow-sm">
              <div className="home-hero-panel flex aspect-[4/4] flex-col items-center justify-center rounded-2xl border border-dashed border-[#5F7464]/35 bg-[#F4EFE6] p-8 text-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#2F3B31] text-[#FAF7F2]">
                  <Leaf className="h-8 w-8 text-[#B08D57]" />
                </span>

                <p className="font-display mt-5 text-2xl font-bold text-[#232B24]">
                  Sola Naturals
                </p>

                <p className="mt-2 text-sm leading-relaxed text-[#646D65]">
                  عناية طبيعية وأسلوب حياة هادئ مستوحى من نقاء الطبيعة، مع
                  خدمة موثوقة في جميع إمارات الدولة.
                </p>

                <div className="mt-6 grid w-full grid-cols-2 gap-3 text-xs text-[#4A5D4E]">
                  <div className="home-hero-stat rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] p-3">
                    توصيل للإمارات السبع
                  </div>

                  <div className="home-hero-stat rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] p-3">
                    تسعير شفاف بالدرهم (AED)
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Value Pillars */}

      <section className="home-value-section border-b border-[#E2D9C8] bg-[#FAF7F2] py-10">
        <div className="sola-container grid gap-6 sm:grid-cols-3">
          <div className="home-value-card flex items-start gap-3.5 rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/50 p-5">
            <Sparkles className="mt-0.5 h-6 w-6 shrink-0 text-[#5F7464]" />

            <div>
              <h2 className="text-base font-bold text-[#232B24]">
                جودة طبيعية منتقاة
              </h2>

              <p className="mt-1 text-xs leading-relaxed text-[#646D65]">
                تشكيلة متنوعة من المنتجات الطبيعية وأسلوب الحياة بتفاصيل
                مدروسة.
              </p>
            </div>
          </div>

          <div className="home-value-card flex items-start gap-3.5 rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/50 p-5">
            <Truck className="mt-0.5 h-6 w-6 shrink-0 text-[#5F7464]" />

            <div>
              <h2 className="text-base font-bold text-[#232B24]">
                توصيل داخل الإمارات
              </h2>

              <p className="mt-1 text-xs leading-relaxed text-[#646D65]">
                تغطية شاملة لأبوظبي ودبي والشارقة وعجمان وأم القيوين ورأس
                الخيمة والفجيرة.
              </p>
            </div>
          </div>

          <div className="home-value-card flex items-start gap-3.5 rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/50 p-5">
            <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-[#5F7464]" />

            <div>
              <h2 className="text-base font-bold text-[#232B24]">
                شفافية ومراجعة دقيقة
              </h2>

              <p className="mt-1 text-xs leading-relaxed text-[#646D65]">
                مراجعة شخصية لكل طلب وتواصل مباشر عبر واتساب لتأكيد التفاصيل
                قبل التنفيذ.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic Store Sections */}

      <div className="home-content sola-container space-y-16 py-14">
        {activeError && (
          <Alert tone="error" title="تعذر الاتصال بقاعدة البيانات">
            {activeError}
          </Alert>
        )}

        {loading ? (
          <Spinner label="جارٍ تحميل المنتجات والأقسام..." />
        ) : (
          <>
            {/* Featured Categories */}

            {categories.length > 0 && (
              <section className="home-categories">
                <div className="mb-6 flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-[#232B24]">
                      الأقسام المميزة
                    </h2>

                    <p className="mt-1 text-sm text-[#646D65]">
                      استكشف تصنيفات المنتجات الطبيعية وأسلوب الحياة
                    </p>
                  </div>

                  <Link
                    to="/catalog"
                    className="text-sm font-semibold text-[#4A5D4E] hover:underline"
                  >
                    عرض الكل
                  </Link>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {categories.map((cat) => (
                    <Link
                      key={cat.id}
                      to={`/catalog?category=${encodeURIComponent(cat.slug)}`}
                      className="home-category-card group rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/60 p-5 transition-all hover:border-[#5F7464] hover:bg-[#EFE9DF]"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold text-[#232B24] group-hover:text-[#4A5D4E]">
                          {cat.name}
                        </h3>

                        <ArrowLeft className="h-4 w-4 text-[#5F7464]" />
                      </div>

                      {cat.description && (
                        <p className="mt-2 line-clamp-2 text-xs text-[#646D65]">
                          {cat.description}
                        </p>
                      )}
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* Featured Products */}

            {featuredProducts.length > 0 && (
              <section className="home-products-section">
                <div className="mb-6 flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-[#232B24]">
                      منتجات مختارة
                    </h2>

                    <p className="mt-1 text-sm text-[#646D65]">
                      اختياراتنا الأبرز لهذا الموسم
                    </p>
                  </div>

                  <Link
                    to="/catalog"
                    className="text-sm font-semibold text-[#4A5D4E] hover:underline"
                  >
                    تصفح الكتالوج
                  </Link>
                </div>

                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {featuredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onAdded={handleAdded}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Best Sellers */}

            {bestSellers.length > 0 && (
              <section className="home-products-section">
                <div className="mb-6 flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-[#232B24]">
                      الأكثر طلباً
                    </h2>

                    <p className="mt-1 text-sm text-[#646D65]">
                      المنتجات الأكثر مبيعاً استناداً إلى طلبات العملاء الفعلية
                    </p>
                  </div>
                </div>

                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {bestSellers.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onAdded={handleAdded}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* New Arrivals */}

            <section className="home-products-section">
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-[#232B24]">
                    أحدث الإضافات
                  </h2>

                  <p className="mt-1 text-sm text-[#646D65]">
                    أحدث المنتجات المنشورة في المتجر
                  </p>
                </div>

                <Link
                  to="/catalog?sort=newest"
                  className="text-sm font-semibold text-[#4A5D4E] hover:underline"
                >
                  عرض المزيد
                </Link>
              </div>

              {!activeError && newArrivals.length === 0 ? (
                <div className="home-empty-state rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/50 p-10 text-center">
                  <p className="text-base font-semibold text-[#232B24]">
                    لا توجد منتجات منشورة حالياً.
                  </p>

                  <p className="mt-2 text-sm text-[#646D65]">
                    يمكن لإدارة المتجر إضافة المنتجات ونشرها مباشرة من لوحة
                    الإدارة دون إعادة بناء الموقع.
                  </p>
                </div>
              ) : (
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {newArrivals.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onAdded={handleAdded}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* Brand Introduction Banner */}

        <section className="home-brand-banner rounded-3xl border border-[#E2D9C8] bg-[#2F3B31] p-8 text-[#FAF7F2] sm:p-12">
          <div className="grid items-center gap-8 md:grid-cols-12">
            <div className="md:col-span-8">
              <h2 className="font-display text-3xl font-bold">
                لماذا Sola Naturals؟
              </h2>

              <p className="mt-4 text-sm leading-relaxed text-[#FAF7F2]/85 sm:text-base">
                {settings?.public_content?.about_body ||
                  'نؤمن في Sola Naturals بأن العناية الطبيعية تبدأ بالبساطة والوضوح. نلتزم بتقديم منتجات موثوقة لعملائنا في دولة الإمارات العربية المتحدة مع تجربة تسوق سلسة وأسعار واضحة بالدرهم الإماراتي.'}
              </p>

              <div className="mt-6 flex flex-wrap gap-4 text-xs text-[#E2D9C8]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle className="h-4 w-4 text-[#B08D57]" />
                  عملة إماراتية (AED)
                </span>

                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle className="h-4 w-4 text-[#B08D57]" />
                  توقيت الإمارات (Asia/Dubai)
                </span>

                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle className="h-4 w-4 text-[#B08D57]" />
                  خدمة عملاء عبر واتساب
                </span>
              </div>
            </div>

            <div className="flex justify-start md:col-span-4 md:justify-end">
              <Link to="/catalog">
                <Button variant="secondary" size="lg">
                  استكشف المتجر الآن
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
