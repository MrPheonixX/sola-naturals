import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Leaf, Minus, Plus, Trash2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { useCart } from '../../contexts/CartContext';
import { formatAed } from '../../lib/uae';

export const CartPage: React.FC = () => {
  const { items, subtotal, updateQuantity, removeItem } = useCart();

  return (
    <div className="sola-container py-10">
      <PageMeta title="سلة التسوق" />
      <h1 className="font-display text-3xl font-bold text-[#232B24] sm:text-4xl">سلة التسوق</h1>
      <p className="mt-1.5 text-sm text-[#646D65]">
        جميع الأسعار بالدرهم الإماراتي (AED) ويتم التحقق النهائي منها على الخادم عند إتمام الطلب.
      </p>

      {items.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-[#E2D9C8] bg-[#F4EFE6]/50 p-12 text-center">
          <p className="text-lg font-bold text-[#232B24]">سلة التسوق فارغة حالياً</p>
          <p className="mt-2 text-sm text-[#646D65]">
            تصفح منتجات Sola Naturals الطبيعية وأضف ما يناسبك إلى السلة.
          </p>
          <Link to="/catalog" className="mt-6 inline-block">
            <Button>تصفح المنتجات</Button>
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {items.map((item) => (
              <div
                key={item.productId}
                className="flex flex-col gap-4 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-4">
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#EFE9DF]">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#5F7464]">
                        <Leaf className="h-6 w-6" />
                      </div>
                    )}
                  </div>
                  <div>
                    <Link
                      to={`/product/${item.slug}`}
                      className="text-base font-bold text-[#232B24] hover:text-[#4A5D4E]"
                    >
                      {item.name}
                    </Link>
                    <p className="mt-1 text-xs text-[#646D65]">
                      سعر الوحدة: {formatAed(item.price)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div className="flex items-center rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                      className="p-2 text-[#232B24] cursor-pointer"
                      aria-label="تقليل الكمية"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="min-w-8 text-center text-sm font-bold">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                      disabled={item.quantity >= item.maxStock}
                      className="p-2 text-[#232B24] disabled:opacity-40 cursor-pointer"
                      aria-label="زيادة الكمية"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <span className="min-w-24 text-left text-sm font-bold text-[#2F3B31]">
                    {formatAed(item.price * item.quantity)}
                  </span>

                  <button
                    type="button"
                    onClick={() => removeItem(item.productId)}
                    className="rounded-lg p-2 text-[#9B3B3B] hover:bg-[#9B3B3B]/10 cursor-pointer"
                    aria-label="إزالة المنتج"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <aside className="lg:col-span-4">
            <div className="sticky top-28 rounded-3xl border border-[#E2D9C8] bg-[#F4EFE6]/70 p-6">
              <h2 className="text-lg font-bold text-[#232B24]">ملخص السلة</h2>
              <div className="mt-4 space-y-3 border-t border-[#E2D9C8] pt-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#646D65]">المجموع الفرعي</span>
                  <span className="font-bold text-[#232B24]">{formatAed(subtotal)}</span>
                </div>
                <div className="flex justify-between text-xs text-[#646D65]">
                  <span>رسوم التوصيل (الإمارات)</span>
                  <span>تُحتسب حسب الإمارة عند الدفع</span>
                </div>
              </div>

              <Link to="/checkout" className="mt-6 block">
                <Button size="lg" className="w-full">
                  <span>إتمام الطلب</span>
                  <ArrowLeft className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/catalog" className="mt-3 block text-center text-xs text-[#5F7464] hover:underline">
                متابعة التسوق
              </Link>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
