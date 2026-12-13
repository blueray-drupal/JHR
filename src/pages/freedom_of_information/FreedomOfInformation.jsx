import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import PageLayout from "../../layout/page_layout/PageLayout";
import DrupalWebform from "../../components/drupalWebForm/DrupalWebform";
import RecaptchaWidget from "../../components/recaptcha/RecaptchaWidget";
import { useLanguage } from "../../context/LanguageContext";
import "./FreedomOfInformation.css";

const FORM_MESSAGES = {
    loading: "جاري تحميل النموذج...",
    loadError: "تعذر تحميل النموذج، يرجى المحاولة لاحقاً.",
    empty: "لا توجد حقول في هذا النموذج.",
    successTitle: "تم الإرسال بنجاح",
    successText: "تم استلام طلبك للحصول على المعلومات، وسيتم الرد عليك وفق المدة القانونية.",
    errorTitle: "تعذر الإرسال",
    errorGeneric: "تعذر الإرسال. تحقق من الاتصال ثم أعد المحاولة.",
    submitting: "جاري الإرسال...",
    submitLabel: "إرسال",
    ok: "حسناً",
    fieldRequired: (title) => `أدخل ${title}`,
    choiceRequired: (title) => `اختر ${title}`,
    fileRequired: (title) => `اختر ملفاً في حقل ${title}`,
    confirmRequired: (title) => `يجب تحديد ${title} قبل الإرسال`,
    invalidEmail: (title) => `أدخل بريداً إلكترونياً صحيحاً في حقل ${title}`,
    invalidPhone: (title) => `أدخل رقم هاتف صحيحاً في حقل ${title}، مثل 0791234567`,
    invalidNationalId: (title) => `أدخل ${title} بأرقام فقط`,
    invalidUrl: (title) => `أدخل رابطاً صحيحاً يبدأ بـ http في حقل ${title}`,
};

const FIELD_ROWS = [
    ["first_name", "father_name"],
    ["grandfather_name", "family_name"],
    ["residence_governorate", "residence_city"],
    ["work_governorate", "work_city"],
    ["phone_number", "fax_number"],
];

const CONSENT_TEXT =
    "أقر بأن المعلومات المذكورة صحيحة والتزم بأن استخدم المعلومات للغرض الذي تم الحصول عليها من أجله وأن أشير إلى مصدر المعلومة التي حصلت عليها والمعلومات الببلوغرافية حسب الأصول العلمية والقانونية المرعية";

const FIELD_OVERRIDES = {
    personal_document: { placeholder: "حمل ملف" },
    additional_documents: { placeholder: "حمل ملف" },
    consent: {
        title: CONSENT_TEXT,
        description: CONSENT_TEXT,
    },
};

const FOI_NOTICE_ITEMS = [
    "ألتزم بأن استخدم المعلومات للغرض الذي تم الحصول عليها من أجله وأن أشير إلى مصدر المعلومة التي حصلت عليها والمعلومات الببليوغرافية وحسب الأصول العلمية والقانونية المرعية",
    "يتم إجابة الطلب أو رفضه خلال ثلاثين يوماً من اليوم التالي لتاريخ تقديم الطلب",
    "يعتبر الامتناع عن الرد ضمن المدة المحددة قراراً بالرفض",
    "في حال عدم حصولك على المعلومة يحق لك تقديم شكوى إلى مجلس المعلومات بواسطة مفوض المعلومات / مدير عام دائرة المكتبة الوطنية",
    "ملاحظة: تأكد من حصولك على الرقم المرجعي",
];

function FreedomOfInformation() {
    const { t, lang } = useLanguage();
    const recaptchaRef = useRef(null);
    const [captchaToken, setCaptchaToken] = useState("");
    const [captchaError, setCaptchaError] = useState("");

    const breadcrumb = [
        { title: "الرئيسية", link: "/" },
        { title: "حق الحصول على معلومة", link: null },
    ];

    const today = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Amman",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    }).format(new Date());

    const handleCaptchaChange = (token) => {
        setCaptchaToken(token || "");
        if (token) setCaptchaError("");
    };

    const beforeSubmit = async () => {
        if (!captchaToken) {
            setCaptchaError("يرجى تأكيد أنك لست روبوتاً");
            return false;
        }

        return true;
    };

    useEffect(() => {
        if (!captchaError) return undefined;
        const widget = document.getElementById("foi-recaptcha");
        widget?.scrollIntoView({ behavior: "smooth", block: "center" });
        widget?.focus();
        return undefined;
    }, [captchaError]);

    useLayoutEffect(() => {
        window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    }, []);

    return (
        <PageLayout pageTitle="حق الحصول على معلومة" breadcrumb={breadcrumb}>
            <div id="foi-form-top" className="foi-form">
                <div className="foi-card">
                    {t("تاريخ تقديم الطلب") ? (
                        <div className="foi-date-bar">
                            <span className="foi-date-label">{t("تاريخ تقديم الطلب")}</span>
                            <span className="foi-date-value">{today}</span>
                        </div>
                    ) : null}

                    <DrupalWebform
                        webformId="right_to_access_information"
                        className="foi-webform"
                        submitLabel="إرسال"
                        fieldRows={FIELD_ROWS}
                        fieldOverrides={FIELD_OVERRIDES}
                        messages={FORM_MESSAGES}
                        beforeSubmit={beforeSubmit}
                        extraData={{ "g-recaptcha-response": captchaToken }}
                        onSuccess={() => recaptchaRef.current?.reset()}
                        afterFields={{
                            additional_documents: (
                                <>
                                    {FOI_NOTICE_ITEMS.some((item) => t(item)) ? (
                                        <div className="foi-notice" role="note">
                                            <ul className="foi-notice-list">
                                                {FOI_NOTICE_ITEMS.map((item) => {
                                                    const text = t(item);
                                                    return text ? <li key={item}>{text}</li> : null;
                                                })}
                                            </ul>
                                        </div>
                                    ) : null}
                                    <RecaptchaWidget
                                        ref={recaptchaRef}
                                        hl={lang === "en" ? "en" : "ar"}
                                        onChange={handleCaptchaChange}
                                        describedBy={captchaError ? "foi-recaptcha-error" : undefined}
                                        invalid={Boolean(captchaError)}
                                    />
                                    {captchaError ? (
                                        <p id="foi-recaptcha-error" className="foi-recaptcha-error" role="alert">{t(captchaError)}</p>
                                    ) : null}
                                </>
                            ),
                        }}
                    />
                </div>
            </div>
        </PageLayout>
    );
}

export default FreedomOfInformation;
