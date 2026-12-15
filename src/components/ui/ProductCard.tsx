import React from 'react';
import { Link } from 'react-router-dom';
import { Leaf, ShoppingBag } from 'lucide-react';
import { useCart } from '../../contexts/CartContext';
import { getProductImageUrl } from '../../lib/supabase';
import { formatAed } from '../../lib/uae';
import type { Product } from '../../types/database';
import { Button } from './Button';

interface ProductCardProps {
  product: Product;
  onAdded?: (productName: string) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onAdded }) => {
  const { addItem } = useCart();

  const sortedImages = [...(product.product_images ?? [])].sort((a, b) => {
    if (a.is_cover && !b.is_cover) return -1;
    if (!a.is_cover && b.is_cover) return 1;
    return a.sort - b.sort;
  });

  const coverUrl = sortedImages[0] ? getProductImageUrl(sortedImages[0].storage_path) : null;
  const available = product.in_stock && product.stock_quantity > 0;

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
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
      1,
    );
    onAdded?.(product.name);
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] transition-all duration-300 hover:border-[#5F7464]/45 hover:shadow-md">
      <Link
        to={`/product/${product.slug}`}
        className="relative block aspect-[4/4] overflow-hidden bg-[#EFE9DF]"
      >
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#5F7464]/60">
            <Leaf className="h-10 w-10" strokeWidth={1.5} />
            <span className="text-xs">Sola Naturals</span>
          </div>
        )}
        {!available && (
          <span className="absolute top-3 right-3 rounded-full bg-[#232B24]/85 px-3 py-1 text-xs font-medium text-[#FAF7F2]">
            نفدت الكمية
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4">
        {product.category?.name && (
          <span className="mb-1 text-xs font-medium text-[#5F7464]">{product.category.name}</span>
        )}
        <Link to={`/product/${product.slug}`} className="block">
          <h3 className="line-clamp-2 text-lg font-bold text-[#232B24] transition-colors group-hover:text-[#4A5D4E]">
            {product.name}
          </h3>
        </Link>
        {product.short_description && (
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#646D65]">
            {product.short_description}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 pt-4">
          <span className="text-base font-bold text-[#2F3B31]">{formatAed(product.price)}</span>
          <Button
            size="sm"
            variant={available ? 'primary' : 'outline'}
            disabled={!available}
            onClick={handleAdd}
            aria-label={`إضافة ${product.name} إلى السلة`}
          >
            <ShoppingBag className="h-4 w-4" />
            <span>{available ? 'أضف للسلة' : 'غير متوفر'}</span>
          </Button>
        </div>
      </div>
    </article>
  );
};
