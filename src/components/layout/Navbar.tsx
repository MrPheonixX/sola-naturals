import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Leaf,
  Menu,
  Search,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
  Sun,
  Moon,
  Monitor,
  ChevronDown,
} from 'lucide-react';

import { useAuth } from '../../contexts/AuthContext';
import { useCart } from '../../contexts/CartContext';
import { useStoreSettings } from '../../contexts/StoreSettingsContext';
import { NotificationBell } from './NotificationBell';
import { useTheme, type ThemeMode } from '../../contexts/ThemeContext';
export const Navbar: React.FC = () => {
  const { settings } = useStoreSettings();
  const { totalItems } = useCart();
  const { user, adminRole } = useAuth();
  const { theme, setTheme } = useTheme();

const themeIcon =
  theme === 'light' ? (
    <Sun className="h-4 w-4" />
  ) : theme === 'dark' ? (
    <Moon className="h-4 w-4" />
  ) : (
    <Monitor className="h-4 w-4" />
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    navigate(q ? `/catalog?q=${encodeURIComponent(q)}` : '/catalog');
    setMobileOpen(false);
  };

  const navLinks = [
    { to: '/', label: 'الرئيسية' },
    { to: '/catalog', label: 'المنتجات' },
    { to: '/about', label: 'من نحن' },
    { to: '/shopping-guide', label: 'دليل التسوق' },
    { to: '/contact', label: 'تواصل معنا' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2D9C8] bg-[#FAF7F2]/95 backdrop-blur-md">
      <div className="bg-[#2F3B31] px-4 py-1.5 text-center text-xs text-[#FAF7F2]/90">
        التوصيل متاح لجميع إمارات دولة الإمارات العربية المتحدة • جميع الأسعار بالدرهم الإماراتي (AED)
      </div>

      <div className="sola-container flex h-18 items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="rounded-lg p-2 text-[#232B24] hover:bg-[#EFE9DF] lg:hidden cursor-pointer"
            aria-label={mobileOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <Link to="/" className="flex items-center gap-2.5">
            {settings?.logo_url ? (
              <img
                src={settings.logo_url}
                alt={settings.store_name || 'Sola Naturals'}
                className="h-9 w-9 rounded-lg object-cover border border-[#E2D9C8]"
              />
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2F3B31] text-[#FAF7F2]">
                <Leaf className="h-5 w-5 text-[#B08D57]" />
              </span>
            )}
            <div className="leading-tight">
              <span className="font-display block text-lg font-bold tracking-wide text-[#232B24]">
                {settings?.store_name || 'Sola Naturals'}
              </span>
              <span className="block text-[10px] text-[#5F7464]">الإمارات العربية المتحدة</span>
            </div>
          </Link>
        </div>

        <nav className="hidden items-center gap-7 lg:flex" aria-label="التنقل الرئيسي">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className="text-sm font-medium text-[#232B24]/85 transition-colors hover:text-[#4A5D4E]"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <form onSubmit={handleSearch} className="relative hidden md:block">
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ابحث عن منتج طبيعي..."
              className="w-52 rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/70 py-1.5 pr-9 pl-3 text-xs text-[#232B24] placeholder:text-[#646D65] focus:border-[#5F7464] focus:bg-[#FAF7F2] focus:outline-none"
            />
            <Search className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-[#646D65]" />
          </form>

          {adminRole && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#5F7464]/40 bg-[#EFE9DF] px-3 py-1.5 text-xs font-semibold text-[#2F3B31] hover:bg-[#E2D9C8]"
            >
              <ShieldCheck className="h-4 w-4 text-[#5F7464]" />
              <span className="hidden sm:inline">لوحة الإدارة</span>
            </Link>
          )}
          <label className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] text-[#2F3B31] sm:w-[116px]">
  <span className="pointer-events-none absolute inset-0 flex items-center justify-center sm:right-2.5 sm:inset-auto sm:justify-start">
    {themeIcon}
  </span>

  <select
    value={theme}
    onChange={(event) =>
      setTheme(event.target.value as ThemeMode)
    }
    aria-label="اختيار مظهر الموقع"
    className="relative z-10 h-full w-full cursor-pointer appearance-none rounded-xl bg-transparent text-[0px] text-transparent outline-none sm:pr-8 sm:pl-6 sm:text-xs sm:text-[#232B24]"
  >
    <option value="light">فاتح</option>
    <option value="dark">داكن</option>
    <option value="system">تلقائي</option>
  </select>

  <ChevronDown className="pointer-events-none absolute left-2 hidden h-3.5 w-3.5 sm:block" />
</label>
          <NotificationBell />
          <Link
            to={user ? '/account' : '/login'}
            className="inline-flex items-center gap-1.5 rounded-xl p-2 text-sm text-[#232B24] hover:bg-[#EFE9DF]"
            aria-label={user ? 'حسابي' : 'تسجيل الدخول'}
          >
            <User className="h-5 w-5" />
            <span className="hidden text-xs font-medium sm:inline">
              {user ? 'حسابي' : 'دخول'}
            </span>
          </Link>

          <Link
            to="/cart"
            className="relative inline-flex items-center gap-1.5 rounded-xl bg-[#2F3B31] px-3 py-2 text-xs font-medium text-[#FAF7F2] transition-colors hover:bg-[#4A5D4E]"
            aria-label="سلة التسوق"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">السلة</span>
            {totalItems > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#B08D57] px-1 text-[11px] font-bold text-[#FAF7F2]">
                {totalItems}
              </span>
            )}
          </Link>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#E2D9C8] bg-[#FAF7F2] px-4 py-4 lg:hidden">
          <form onSubmit={handleSearch} className="relative mb-4">
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ابحث عن منتج..."
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6] py-2 pr-9 pl-3 text-sm text-[#232B24] focus:border-[#5F7464] focus:outline-none"
            />
            <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#646D65]" />
          </form>
          <div className="flex flex-col gap-2">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2 text-sm font-medium text-[#232B24] hover:bg-[#EFE9DF]"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
};
