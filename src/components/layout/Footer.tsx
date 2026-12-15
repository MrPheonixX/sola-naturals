import React from 'react';
import { Link } from 'react-router-dom';
import { Leaf, MessageCircle } from 'lucide-react';
import { useStoreSettings } from '../../contexts/StoreSettingsContext';
import { buildWhatsAppStoreLink } from '../../lib/uae';

export const Footer: React.FC = () => {
  const { settings } = useStoreSettings();
  const contact = settings?.public_contact_information ?? {};
  const whatsappUrl = contact.whatsapp_number
    ? buildWhatsAppStoreLink(contact.whatsapp_number)
    : null;

  return (
    <footer className="mt-20 border-t border-[#E2D9C8] bg-[#EFE9DF]/70 text-[#232B24]">
      <div className="sola-container py-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2F3B31] text-[#FAF7F2]">
                <Leaf className="h-5 w-5 text-[#B08D57]" />
              </span>
              <span className="font-display text-xl font-bold">
                {settings?.store_name || 'Sola Naturals'}
              </span>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-[#646D65]">
              {settings?.description ||
                'منتجات طبيعية ومنتجات أسلوب حياة مختارة بعناية لعملائنا في دولة الإمارات العربية المتحدة.'}
            </p>
            <p className="mt-3 text-xs font-medium text-[#5F7464]">
              الإمارات العربية المتحدة • العملة: الدرهم الإماراتي (AED)
            </p>
          </div>

          <div>
            <h4 className="mb-4 text-sm font-bold text-[#2F3B31]">التسوق</h4>
            <ul className="space-y-2.5 text-sm text-[#646D65]">
              <li>
                <Link to="/catalog" className="hover:text-[#232B24]">
                  جميع المنتجات
                </Link>
              </li>
              <li>
                <Link to="/shopping-guide" className="hover:text-[#232B24]">
                  دليل التسوق
                </Link>
              </li>
              <li>
                <Link to="/payment-methods" className="hover:text-[#232B24]">
                  وسائل الدفع
                </Link>
              </li>
              <li>
                <Link to="/cart" className="hover:text-[#232B24]">
                  سلة التسوق
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-4 text-sm font-bold text-[#2F3B31]">السياسات والمعلومات</h4>
            <ul className="space-y-2.5 text-sm text-[#646D65]">
              <li>
                <Link to="/about" className="hover:text-[#232B24]">
                  من نحن
                </Link>
              </li>
              <li>
                <Link to="/shipping-policy" className="hover:text-[#232B24]">
                  سياسة الشحن والتوصيل
                </Link>
              </li>
              <li>
                <Link to="/return-policy" className="hover:text-[#232B24]">
                  سياسة الاستبدال والاسترجاع
                </Link>
              </li>
              <li>
                <Link to="/privacy-policy" className="hover:text-[#232B24]">
                  سياسة الخصوصية
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-[#232B24]">
                  الشروط والأحكام
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-4 text-sm font-bold text-[#2F3B31]">خدمة العملاء (الإمارات)</h4>
            <ul className="space-y-2.5 text-sm text-[#646D65]">
              {contact.working_hours && <li>{contact.working_hours}</li>}
              {contact.support_email && <li>البريد: {contact.support_email}</li>}
              <li>
                <Link to="/contact" className="font-medium text-[#4A5D4E] hover:underline">
                  نموذج التواصل المباشر
                </Link>
              </li>
              {whatsappUrl && (
                <li className="pt-1">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2F3B31] px-4 py-2 text-xs font-medium text-[#FAF7F2] hover:bg-[#4A5D4E]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>تواصل عبر واتساب</span>
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-[#E2D9C8] pt-6 text-xs text-[#646D65] sm:flex-row">
          <p>© {new Date().getFullYear()} Sola Naturals. جميع الحقوق محفوظة — الإمارات العربية المتحدة.</p>
          <p>التوقيت المعتمد: Asia/Dubai (GST)</p>
        </div>
      </div>
    </footer>
  );
};
