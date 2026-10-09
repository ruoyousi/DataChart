import { createI18n } from "vue-i18n";
import zh from "./locales/zh";
import en from "./locales/en";

export const i18n = createI18n({
  legacy: false,
  locale: "zh",
  fallbackLocale: "en",
  messages: { zh, en },
});

// 记录用户上次选择的语言（localStorage 持久化）
export const STORAGE_KEY = "data-chart-lang";

export function loadSavedLocale(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "zh" || saved === "en") return saved;
  } catch {
    /* ignore */
  }
  return "zh";
}
