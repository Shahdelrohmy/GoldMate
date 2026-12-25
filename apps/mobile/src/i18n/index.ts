
import { I18nManager, Platform } from 'react-native';
import { reloadAppAsync } from 'expo';
import { getLocales } from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';

import ar from './ar.json';
import en from './en.json';
// M1 (W4) texts live in their own files so they never conflict with the base files.
import arM1 from './m1.ar.json';
import enM1 from './m1.en.json';
// M2 (W4) texts, same idea: their own files.
import arM2 from './m2.ar.json';
import enM2 from './m2.en.json';
// Month 1 UI polish texts (profile, settings, shop header).
import arMvp from './mvp.ar.json';
import enMvp from './mvp.en.json';
import arOrders from './orders.ar.json';
import enOrders from './orders.en.json';
import arUi from './ui.ar.json';
import enUi from './ui.en.json';

export type Language = 'ar' | 'en';

const LANGUAGE_KEY = '@goldmate_language';

async function getSavedLanguage(): Promise<Language | null> {
  try {
    let savedLanguage: string | null = null;

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        savedLanguage = window.localStorage.getItem(LANGUAGE_KEY);
      }
    } else {
      savedLanguage = await AsyncStorage.getItem(LANGUAGE_KEY);
    }

    return savedLanguage === 'ar' || savedLanguage === 'en'
      ? savedLanguage
      : null;
  } catch {
    return null;
  }
}

async function saveLanguage(language: Language) {
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(LANGUAGE_KEY, language);
      }
    } else {
      await AsyncStorage.setItem(LANGUAGE_KEY, language);
    }
  } catch (error) {
    console.error('Failed to save language:', error);
  }
}

async function initializeI18n() {
  const savedLanguage = await getSavedLanguage();

  // First launch follows the phone language (F-04).
  const phoneLanguage: Language = getLocales()[0]?.languageCode === 'ar' ? 'ar' : 'en';
  const startLanguage: Language = savedLanguage ?? phoneLanguage;

  await i18n.use(initReactI18next).init({
    resources: {
      ar: { translation: { ...ar, ...arM1, ...arM2, ...arUi, ...arMvp, ...arOrders } },
      en: { translation: { ...en, ...enM1, ...enM2, ...enUi, ...enMvp, ...enOrders } },
    },
    lng: startLanguage,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
  });

  await syncDirection(startLanguage);
}

// Direction (RTL/LTR) only changes after the app reloads. Returns true when a reload was started.
async function syncDirection(language: Language): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const wantsRTL = language === 'ar';
  if (I18nManager.isRTL === wantsRTL) return false;
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(wantsRTL);
  try {
    await reloadAppAsync();
  } catch {
    // Some dev builds cannot reload by themselves: the user must reopen the app once.
  }
  return true;
}

const i18nReady = initializeI18n();

export { i18n, i18nReady };

export function useLanguage() {
  const { t, i18n: instance } = useTranslation();

  const language: Language =
    instance.language === 'ar' ? 'ar' : 'en';

  const setLanguage = async (next: Language) => {
    await i18nReady;

    await saveLanguage(next);
    await instance.changeLanguage(next);

    await syncDirection(next);
  };

  return { t, language, setLanguage };
}