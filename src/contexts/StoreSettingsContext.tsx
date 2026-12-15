import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { hasSupabaseConfig } from '../lib/env';
import { getSupabaseClient } from '../lib/supabase';
import type { StorePublicSettings } from '../types/database';

interface StoreSettingsContextValue {
  settings: StorePublicSettings | null;
  loading: boolean;
  connectionError: string | null;
  refreshSettings: () => Promise<void>;
}

const DEFAULT_FALLBACK_SETTINGS: StorePublicSettings = {
  id: 'default',
  store_name: 'Sola Naturals',
  logo_url: '',
  description:
    'علامة إماراتية تُعنى بالمنتجات الطبيعية ومنتجات أسلوب الحياة الهادئ في دولة الإمارات العربية المتحدة.',
  public_contact_information: {
    country: 'الإمارات العربية المتحدة',
    timezone: 'Asia/Dubai',
  },
  currency: 'AED',
  enabled_payment_methods: [],
  public_content: {},
  updated_at: '',
};

const StoreSettingsContext = createContext<StoreSettingsContextValue | undefined>(undefined);

export const StoreSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<StorePublicSettings | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const refreshSettings = useCallback(async () => {
    setLoading(true);
    if (!hasSupabaseConfig()) {
      setConnectionError('متغيرات الاتصال بـ Supabase غير مهيأة.');
      setSettings(DEFAULT_FALLBACK_SETTINGS);
      setLoading(false);
      return;
    }

    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('store_public_settings')
        .select('*')
        .eq('id', 'default')
        .maybeSingle();

      if (error) {
        setConnectionError('تعذر الاتصال بقاعدة بيانات المتجر في الوقت الحالي.');
        setSettings(DEFAULT_FALLBACK_SETTINGS);
      } else {
        setConnectionError(null);
        setSettings((data as StorePublicSettings | null) ?? DEFAULT_FALLBACK_SETTINGS);
      }
    } catch {
      setConnectionError('تعذر الوصول إلى خادم قاعدة البيانات.');
      setSettings(DEFAULT_FALLBACK_SETTINGS);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSettings();
  }, [refreshSettings]);

  return (
    <StoreSettingsContext.Provider
      value={{
        settings,
        loading,
        connectionError,
        refreshSettings,
      }}
    >
      {children}
    </StoreSettingsContext.Provider>
  );
};

export function useStoreSettings(): StoreSettingsContextValue {
  const ctx = useContext(StoreSettingsContext);
  if (!ctx) throw new Error('useStoreSettings must be used inside StoreSettingsProvider');
  return ctx;
}
