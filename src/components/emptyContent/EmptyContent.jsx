import { useLanguage } from "../../context/LanguageContext";
import "./EmptyContent.css";

export default function EmptyContent() {
    const { t } = useLanguage();

    return (
        <p className="empty-content" role="status">
            {t("لا يوجد محتوى منشور")}
        </p>
    );
}
