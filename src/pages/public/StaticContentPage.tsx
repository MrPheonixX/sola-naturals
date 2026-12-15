import React from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { Spinner } from '../../components/ui/Spinner';
import { useStoreSettings } from '../../contexts/StoreSettingsContext';

export type ContentKey =
  | 'about_body'
  | 'shopping_guide'
  | 'shipping_policy'
  | 'return_policy'
  | 'privacy_policy'
  | 'terms_conditions';

interface StaticContentPageProps {
  title: string;
  subtitle: string;
  contentKey: ContentKey;
  fallbackBody: string;
}

export const StaticContentPage: React.FC<StaticContentPageProps> = ({
  title,
  subtitle,
  contentKey,
  fallbackBody,
}) => {
  const { settings, loading, connectionError } = useStoreSettings();

  const body = settings?.public_content?.[contentKey]?.trim() || fallbackBody;

  return (
    <div className="sola-container py-12">
      <PageMeta title={title} description={subtitle} />

      <div className="mx-auto max-w-3xl">
        <span className="text-xs font-semibold text-[#5F7464]">Sola Naturals — الإمارات</span>
        <h1 className="font-display mt-2 text-3xl font-bold text-[#232B24] sm:text-4xl">
          {title}
        </h1>
        <p className="mt-2 text-base text-[#646D65]">{subtitle}</p>

        {connectionError && (
          <Alert tone="warning" className="mt-6">
            {connectionError}
          </Alert>
        )}

        {loading ? (
          <Spinner />
        ) : (
          <div className="mt-8 rounded-3xl border border-[#E2D9C8] bg-[#F4EFE6]/50 p-6 sm:p-10">
            <div className="whitespace-pre-line text-sm leading-loose text-[#232B24] sm:text-base">
              {body}
            </div>
            <div className="mt-8 border-t border-[#E2D9C8] pt-6 flex flex-wrap gap-3">
              <Link to="/catalog">
                <Button>تصفح المنتجات</Button>
              </Link>
              <Link to="/contact">
                <Button variant="outline">تواصل معنا</Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
