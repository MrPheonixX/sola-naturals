import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="sola-container py-20 text-center">
      <PageMeta title="الصفحة غير موجودة" />
      <p className="text-sm font-semibold text-[#5F7464]">404</p>
      <h1 className="font-display mt-2 text-4xl font-bold text-[#232B24]">الصفحة غير موجودة</h1>
      <p className="mt-3 text-sm text-[#646D65]">
        عذراً، الرابط الذي تحاول زيارته غير متاح أو تم نقله.
      </p>
      <div className="mt-8 flex justify-center gap-3">
        <Link to="/">
          <Button>العودة للرئيسية</Button>
        </Link>
        <Link to="/catalog">
          <Button variant="outline">تصفح المنتجات</Button>
        </Link>
      </div>
    </div>
  );
};
