import { useLanguage } from "../../context/LanguageContext";
import "./TranslationUnavailable.css";

export function carryUntranslated(source, list) {
    if (source?.untranslated) {
        Object.defineProperty(list, "untranslated", { value: true, enumerable: false });
    }
    return list;
}

export default function TranslationUnavailable({ compact = false }) {
    const { t } = useLanguage();

    return (
        <p
            className={`translation-unavailable${compact ? " translation-unavailable--compact" : ""}`}
            role="status"
        >
            {t("الترجمة غير متوفرة حالياً")}
        </p>
    );
}
