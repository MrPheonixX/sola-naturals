import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Check, Leaf, Minus, Plus, ShoppingBag } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { ProductCard } from '../../components/ui/ProductCard';
import { Spinner } from '../../components/ui/Spinner';
import { useCart } from '../../contexts/CartContext';
import { hasSupabaseConfig } from '../../lib/env';
import { getProductImageUrl, getSupabaseClient } from '../../lib/supabase';
import { formatAed } from '../../lib/uae';
import type { Product } from '../../types/database';

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { addItem } = useCart();

  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addedBanner, setAddedBanner] = useState(false);

  useEffect(() => {
    let active = true;
    const loadProduct = async () => {
      if (!slug || !hasSupabaseConfig()) {
        setError('تعذر تحميل تفاصيل المنتج.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      setSelectedImageIdx(0);
      setQuantity(1);

      try {
        const supabase = getSupabaseClient();
        const { data, error: prodErr } = await supabase
          .from('products')
          .select('*, category:categories(*), product_images(*)')
          .eq('slug', slug)
          .eq('published', true)
          .maybeSingle();

        if (!active) return;

        if (prodErr) {
          setError('تعذر الاتصال بقاعدة البيانات لتحميل المنتج.');
          setLoading(false);
          return;
        }

        if (!data) {
          setProduct(null);
          setLoading(false);
          return;
        }

        const loadedProduct = data as Product;
        setProduct(loadedProduct);

        if (loadedProduct.category_id) {
          const { data: relData } = await supabase
            .from('products')
            .select('*, category:categories(*), product_images(*)')
            .eq('published', true)
            .eq('category_id', loadedProduct.category_id)
            .neq('id', loadedProduct.id)
            .limit(4);
          if (active && relData) setRelated(relData as Product[]);
        } else {
          setRelated([]);
        }
      } catch {
        if (active) setError('تعذر الاتصال بخادم المتجر.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadProduct();
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="sola-container py-12">
        <Spinner label="جارٍ تحميل تفاصيل المنتج..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="sola-container py-12">
        <Alert tone="error" title="خطأ في التحميل">
          {error}
        </Alert>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="sola-container py-16 text-center">
        <PageMeta title="المنتج غير موجود" />
        <h1 className="text-2xl font-bold text-[#232B24]">المنتج غير متاح أو غير موجود</h1>
        <p className="mt-2 text-sm text-[#646D65]">
          قد يكون هذا المنتج مخفياً أو تم حذفه من المتجر.
        </p>
        <Link to="/catalog" className="mt-6 inline-block">
          <Button>العودة إلى الكتالوج</Button>
        </Link>
      </div>
    );
  }

  const images = [...(product.product_images ?? [])].sort((a, b) => {
    if (a.is_cover && !b.is_cover) return -1;
    if (!a.is_cover && b.is_cover) return 1;
    return a.sort - b.sort;
  });

  const activeImageUrl = images[selectedImageIdx]
    ? getProductImageUrl(images[selectedImageIdx].storage_path)
    : null;
  const coverUrl = images[0] ? getProductImageUrl(images[0].storage_path) : null;
  const available = product.in_stock && product.stock_quantity > 0;

  const handleAddToCart = () => {
    if (!available) return;
    addItem(
      {
        productId: product.id,
        slug: product.slug,
        name: product.name,
        price: Number(product.price),
        maxStock: product.stock_quantity,
        imageUrl: coverUrl,
      },
      quantity,
    );
    setAddedBanner(true);
    setTimeout(() => setAddedBanner(false), 4000);
  };

  return (
    <div className="sola-container py-10">
      <PageMeta title={product.name} description={product.short_description || product.description} />

      <div className="mb-6 flex items-center gap-2 text-xs text-[#646D65]">
        <Link to="/catalog" className="inline-flex items-center gap-1 hover:text-[#232B24]">
          <ArrowRight className="h-3.5 w-3.5" />
          <span>العودة للكتالوج</span>
        </Link>
        {product.category && (
          <>
            <span>/</span>
            <Link
              to={`/catalog?category=${encodeURIComponent(product.category.slug)}`}
              className="hover:text-[#232B24]"
            >
              {product.category.name}
            </Link>
          </>
        )}
      </div>

      <div className="grid gap-10 lg:grid-cols-12">
        {/* Image Gallery */}
        <div className="lg:col-span-6">
          <div className="aspect-square overflow-hidden rounded-3xl border border-[#E2D9C8] bg-[#EFE9DF]">
            {activeImageUrl ? (
              <img
                src={activeImageUrl}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-[#5F7464]/60">
                <Leaf className="h-14 w-14" strokeWidth={1.4} />
                <span className="text-sm">Sola Naturals</span>
              </div>
            )}
          </div>

          {images.length > 1 && (
            <div className="mt-4 grid grid-cols-5 gap-3">
              {images.map((img, idx) => {
                const thumbUrl = getProductImageUrl(img.storage_path);
                return (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`aspect-square overflow-hidden rounded-xl border-2 transition cursor-pointer ${
                      idx === selectedImageIdx
                        ? 'border-[#2F3B31]'
                        : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    {thumbUrl && (
                      <img
                        src={thumbUrl}
                        alt={`${product.name} ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="flex flex-col lg:col-span-6">
          {product.category && (
            <span className="text-xs font-semibold text-[#5F7464]">{product.category.name}</span>
          )}
          <h1 className="font-display mt-2 text-3xl font-bold text-[#232B24] sm:text-4xl">
            {product.name}
          </h1>

          <div className="mt-4 flex items-center gap-4">
            <span className="text-2xl font-bold text-[#2F3B31]">{formatAed(product.price)}</span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                available
                  ? 'bg-[#2F6B48]/15 text-[#235237]'
                  : 'bg-[#9B3B3B]/15 text-[#7E2C2C]'
              }`}
            >
              {available ? `متوفر (${product.stock_quantity} قطعة)` : 'نفدت الكمية'}
            </span>
          </div>

          {product.short_description && (
            <p className="mt-4 text-base leading-relaxed text-[#4A5D4E]">
              {product.short_description}
            </p>
          )}

          <div className="mt-6 border-t border-[#E2D9C8] pt-6">
            <h2 className="text-sm font-bold text-[#232B24]">تفاصيل المنتج</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#646D65]">
              {product.description || 'لا توجد تفاصيل إضافية مسجلة لهذا المنتج.'}
            </p>
          </div>

          {/* Quantity & Add to cart */}
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <div className="flex items-center rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={!available || quantity <= 1}
                className="p-3 text-[#232B24] disabled:opacity-40 cursor-pointer"
                aria-label="تقليل الكمية"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="min-w-10 text-center text-sm font-bold">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(product.stock_quantity, q + 1))}
                disabled={!available || quantity >= product.stock_quantity}
                className="p-3 text-[#232B24] disabled:opacity-40 cursor-pointer"
                aria-label="زيادة الكمية"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <Button
              size="lg"
              disabled={!available}
              onClick={handleAddToCart}
              className="flex-1 sm:flex-initial"
            >
              <ShoppingBag className="h-5 w-5" />
              <span>{available ? 'إضافة إلى سلة التسوق' : 'غير متوفر حالياً'}</span>
            </Button>
          </div>

          {addedBanner && (
            <div className="mt-4 flex items-center justify-between rounded-xl border border-[#2F6B48]/30 bg-[#2F6B48]/10 px-4 py-3 text-sm text-[#1F4A31]">
              <span className="flex items-center gap-2">
                <Check className="h-4 w-4" />
                تمت إضافة المنتج إلى السلة بنجاح.
              </span>
              <Link to="/cart" className="font-bold underline">
                عرض السلة
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-16 border-t border-[#E2D9C8] pt-12">
          <h2 className="mb-6 text-2xl font-bold text-[#232B24]">منتجات ذات صلة</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
