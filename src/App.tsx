import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { StoreLayout } from './components/layout/StoreLayout';
import { AuthProvider } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import { StoreSettingsProvider } from './contexts/StoreSettingsContext';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { AccountPage } from './pages/customer/AccountPage';
import { CatalogPage } from './pages/public/CatalogPage';
import { ContactPage } from './pages/public/ContactPage';
import { HomePage } from './pages/public/HomePage';
import { NotFoundPage } from './pages/public/NotFoundPage';
import { PaymentMethodsPage } from './pages/public/PaymentMethodsPage';
import { ProductDetailPage } from './pages/public/ProductDetailPage';
import { StaticContentPage } from './pages/public/StaticContentPage';
import { CartPage } from './pages/shop/CartPage';
import { CheckoutPage } from './pages/shop/CheckoutPage';
import { OrderConfirmationPage } from './pages/shop/OrderConfirmationPage';
import { ThemeProvider } from './contexts/ThemeContext';
export const App: React.FC = () => {
  return (
 <BrowserRouter>
   <ThemeProvider>
     <AuthProvider>
        <StoreSettingsProvider>
          <CartProvider>
            <StoreLayout>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/catalog" element={<CatalogPage />} />
                <Route path="/product/:slug" element={<ProductDetailPage />} />
                <Route path="/cart" element={<CartPage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route path="/order-confirmation" element={<OrderConfirmationPage />} />

                <Route
                  path="/about"
                  element={
                    <StaticContentPage
                      title="من نحن"
                      subtitle="قصة Sola Naturals ورؤيتنا في دولة الإمارات العربية المتحدة"
                      contentKey="about_body"
                      fallbackBody="تأسست Sola Naturals لتقديم منتجات طبيعية وأسلوب حياة راقٍ لعملائنا في دولة الإمارات العربية المتحدة فقط، مع التركيز على البساطة والجودة والموثوقية."
                    />
                  }
                />
                <Route
                  path="/shopping-guide"
                  element={
                    <StaticContentPage
                      title="دليل التسوق"
                      subtitle="خطوات الطلب والتوصيل داخل الإمارات العربية المتحدة"
                      contentKey="shopping_guide"
                      fallbackBody="تصفح الأقسام والمنتجات، أضف المنتجات المطلوبة إلى السلة، ثم أدخل عنوانك داخل إحدى إمارات الدولة السبع واختر وسيلة الدفع المتاحة. بعد إرسال الطلب يتم التواصل معك خلال 24 إلى 48 ساعة لتأكيد الطلب."
                    />
                  }
                />
                <Route path="/payment-methods" element={<PaymentMethodsPage />} />
                <Route
                  path="/shipping-policy"
                  element={
                    <StaticContentPage
                      title="سياسة الشحن والتوصيل"
                      subtitle="نطاق التوصيل والرسوم المعتمدة داخل دولة الإمارات"
                      contentKey="shipping_policy"
                      fallbackBody="يتم التوصيل حصرياً داخل دولة الإمارات العربية المتحدة (أبوظبي، دبي، الشارقة، عجمان، أم القيوين، رأس الخيمة، الفجيرة) وفق رسوم التوصيل المعتمدة بالدرهم الإماراتي (AED)."
                    />
                  }
                />
                <Route
                  path="/return-policy"
                  element={
                    <StaticContentPage
                      title="سياسة الاستبدال والاسترجاع"
                      subtitle="ضمان الجودة وحقوق العميل في دولة الإمارات"
                      contentKey="return_policy"
                      fallbackBody="يمكن طلب الاستبدال أو الاسترجاع للمنتجات غير المفتوحة وبحالتها وتغليفها الأصلي خلال 7 أيام من تاريخ الاستلام داخل دولة الإمارات العربية المتحدة."
                    />
                  }
                />
                <Route
                  path="/privacy-policy"
                  element={
                    <StaticContentPage
                      title="سياسة الخصوصية"
                      subtitle="حماية بيانات العملاء في Sola Naturals"
                      contentKey="privacy_policy"
                      fallbackBody="نلتزم بحماية بيانات عملائنا الشخصية وعناوين التوصيل وعدم مشاركتها مع أي أطراف غير مخولة. تُستخدم البيانات حصرياً لمعالجة الطلبات والتواصل بخصوص الشحن."
                    />
                  }
                />
                <Route
                  path="/terms"
                  element={
                    <StaticContentPage
                      title="الشروط والأحكام"
                      subtitle="الشروط العامة لاستخدام متجر Sola Naturals"
                      contentKey="terms_conditions"
                      fallbackBody="تخضع جميع الطلبات والمعاملات المالية في متجر Sola Naturals للأنظمة المعمول بها في دولة الإمارات العربية المتحدة وتُحتسب جميع الأسعار والمدفوعات بالدرهم الإماراتي (AED) فقط."
                    />
                  }
                />
                <Route path="/contact" element={<ContactPage />} />

                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/account" element={<AccountPage />} />

                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </StoreLayout>
          </CartProvider>
        </StoreSettingsProvider>
      </AuthProvider>
    </ThemeProvider>
  </BrowserRouter>
  );
};

export default App;

export default App;
