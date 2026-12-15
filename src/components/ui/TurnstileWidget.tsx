import React, { useEffect, useRef } from 'react';
import { env } from '../../lib/env';
import { Alert } from './Alert';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          language?: string;
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

interface TurnstileWidgetProps {
  onVerify: (token: string) => void;
  onExpire?: () => void;
  resetSignal?: number;
}

export const TurnstileWidget: React.FC<TurnstileWidgetProps> = ({
  onVerify,
  onExpire,
  resetSignal = 0,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!env.turnstileSiteKey || !containerRef.current) return;

    let cancelled = false;
    const tryRender = () => {
      if (cancelled || !containerRef.current) return;
      if (!window.turnstile) {
        setTimeout(tryRender, 250);
        return;
      }
      if (widgetIdRef.current) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: env.turnstileSiteKey,
        theme: 'light',
        language: 'ar',
        callback: (token) => onVerify(token),
        'expired-callback': () => {
          onVerify('');
          onExpire?.();
        },
        'error-callback': () => {
          onVerify('');
        },
      });
    };

    tryRender();

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
        widgetIdRef.current = null;
      }
    };
  }, [onExpire, onVerify]);

  useEffect(() => {
    if (resetSignal > 0 && widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
      onVerify('');
    }
  }, [resetSignal, onVerify]);

  if (!env.turnstileSiteKey) {
    return (
      <Alert tone="warning" title="التحقق الأمني (Cloudflare Turnstile) بانتظار الإعداد">
        لم يتم تعيين مفتاح الموقع <code>VITE_TURNSTILE_SITE_KEY</code> بعد. يجب إضافته مع المفتاح
        السري <code>TURNSTILE_SECRET_KEY</code> في أسرار Supabase لتفعيل الحماية من الإرسال الآلي.
      </Alert>
    );
  }

  return (
    <div className="rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/60 p-3">
      <div ref={containerRef} />
    </div>
  );
};
