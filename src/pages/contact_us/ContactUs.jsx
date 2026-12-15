import React, { useEffect, useState } from "react";
import PageLayout from "../../layout/page_layout/PageLayout";
import DrupalWebform from "../../components/drupalWebForm/DrupalWebform";
import { parseDrupalSingleNode } from "../../utils/drupalParser";
import { fetchFooterData } from "../../services/api/footerApi";
import "./ContactUs.css";
import { drupalBaseUrl } from '../../services/api/drupalUrl';
import { useLanguage } from "../../context/LanguageContext";
import facebookIcon from "../../../assets/contact-facebook.png";
import instagramIcon from "../../../assets/contact-instagram.png";
import youtubeIcon from "../../../assets/contact-youtube.png";

const SOCIAL_DEFAULTS = [
    {
        id: "facebook",
        title: "فيسبوك",
        className: "fb",
        icon: facebookIcon,
        link: "https://www.facebook.com/JordanHejazRailay/mentions/",
        match: /facebook\.com/i,
    },
    {
        id: "instagram",
        title: "إنستغرام",
        className: "ig",
        icon: instagramIcon,
        link: "https://www.instagram.com/jordan_hejaz_railway_/",
        match: /instagram\.com/i,
    },
    {
        id: "youtube",
        title: "يوتيوب",
        className: "yt",
        icon: youtubeIcon,
        link: "https://www.youtube.com/channel/UCe1TR5Upmef5FYdDaLkq9xw",
        match: /youtube\.com/i,
    },
];

const mergeSocialLinks = () => SOCIAL_DEFAULTS.map((social) => ({ ...social }));

const FORM_MESSAGES = {
    loading: "جاري تحميل النموذج...",
    loadError: "تعذر تحميل النموذج، يرجى المحاولة لاحقاً.",
    empty: "لا توجد حقول في هذا النموذج.",
    successTitle: "تم الإرسال بنجاح",
    successText: "شكراً لتواصلك معنا، سيتم الرد عليك في أقرب وقت.",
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
    invalidUrl: (title) => `أدخل رابطاً صحيحاً يبدأ بـ http في حقل ${title}`,
};

const stripHtml = (html) => (html || "").replace(/<[^>]*>/g, "").trim();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_VALUE_PATTERN = /^[\d\s+\-()]+$/;

function isPhoneLikeValue(value) {
    const trimmed = String(value || "").trim();
    if (!trimmed) return false;
    return (
        PHONE_VALUE_PATTERN.test(trimmed) ||
        trimmed.startsWith("00962") ||
        trimmed.startsWith("+")
    );
}

function ContactInfoText({ title, body }) {
    const value = stripHtml(body);
    const label = title ? `${title}: ` : "";

    if (EMAIL_PATTERN.test(value)) {
        return (
            <span>
                {label}
                <a href={`mailto:${value}`} className="info-contact-link" dir="ltr">
                    {value}
                </a>
            </span>
        );
    }

    if (isPhoneLikeValue(value)) {
        const telHref = `tel:${value.replace(/[^\d+]/g, "")}`;
        return (
            <span>
                {label}
                <a href={telHref} className="info-contact-number info-contact-link" dir="ltr">
                    {value}
                </a>
            </span>
        );
    }

    return <span>{label}{value}</span>;
}

function ContactUs() {
    const { t } = useLanguage();
    const baseUrl = drupalBaseUrl;
    const [page, setPage] = useState(null);
    const [socialLinks, setSocialLinks] = useState(SOCIAL_DEFAULTS);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                const [response, footerData] = await Promise.all([
                    fetch(
                        `${baseUrl}/jsonapi/node/contact_us?include=field_contact_info,field_contact_info.field_media_image,field_contact_info.field_media_image.field_media_image,field_sub_numbers`
                    ),
                    fetchFooterData().catch(() => null),
                ]);

                if (!response.ok) {
                    console.log(response.status);
                }

                const data = await response.json();
                const node = Array.isArray(data.data) ? { ...data, data: data.data[0] } : data;
                setPage(parseDrupalSingleNode(node, baseUrl));

                if (footerData?.socialIcons?.length) {
                    setSocialLinks(mergeSocialLinks(footerData.socialIcons));
                }
            } catch (error) {
                console.log(error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [baseUrl]);

    const map = page?.field_body1?.processed || page?.field_body1?.value || "";
    const contactInfo = page?.paragraphs?.field_contact_info || [];
    const subNumbers = page?.paragraphs?.field_sub_numbers || [];

    const breadcrumb = [
        { title: "الرئيسية", link: "/" },
        { title: "اتصل بنا", link: null },
    ];

    return (
        <PageLayout
            pageTitle="اتصل بنا"
            breadcrumb={breadcrumb}
            isLoading={loading}
            loadingType="form"
        >
            <div className="contact-us-container">

                {/* الخريطة */}
                {map && (
                    <div
                        className="map-wrapper"
                        dangerouslySetInnerHTML={{ __html: map }}
                    />
                )}

                <div className="contact-main-section">

                    {/* معلومات الاتصال */}
                    <div className="contact-info-container">
                        {t("معلومات الاتصال") ? (
                            <h2 className="info-header-title">{t("معلومات الاتصال")}</h2>
                        ) : null}
                        <ul className="info-list">
                            {contactInfo.map((item) => (
                                <li key={item.id}>
                                    {item.image && (
                                        <span className="info-icon">
                                            <img src={item.image} alt="" />
                                        </span>
                                    )}
                                    <ContactInfoText title={item.title} body={item.body} />
                                </li>
                            ))}
                        </ul>

                        <div className="social-media-block">
                            {t("مواقع التواصل الاجتماعي:") ? (
                                <h3>{t("مواقع التواصل الاجتماعي:")}</h3>
                            ) : null}
                            <div className="social-icons">
                                {socialLinks.map((social) => (
                                    <a
                                        key={social.id}
                                        href={social.link || "#"}
                                        className={`social-btn ${social.className}`}
                                        title={t(social.title)}
                                        aria-label={t(social.title)}
                                        target={social.link && social.link !== "#" ? "_blank" : undefined}
                                        rel={social.link && social.link !== "#" ? "noreferrer" : undefined}
                                    >
                                        <img src={social.icon} alt={social.title} className="social-btn-icon" />
                                    </a>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* نموذج التواصل - Drupal Webform */}
                    <div className="contact-form-container">
                        <DrupalWebform
                            webformId="contact_us"
                            className="contact-webform"
                            submitLabel="إرسال"
                            messages={FORM_MESSAGES}
                        />
                    </div>

                </div>

                {/* الأرقام الفرعية */}
                {subNumbers.length > 0 && (
                    <div className="extensions-section">
                        {t("للمزيد من المعلومات يرجى التواصل على الأرقام التالية") ? (
                            <div className="extensions-header">
                                {t("للمزيد من المعلومات يرجى التواصل على الأرقام التالية")}
                            </div>
                        ) : null}
                        <div className="extensions-content">
                            {t("الأرقام الفرعية") ? (
                                <h3 className="sub-header-title">{t("الأرقام الفرعية")}</h3>
                            ) : null}
                            <div className="extensions-grid">
                                {subNumbers.map((item) => (
                                    <div key={item.id} className="ext-box">
                                        {item.title} {stripHtml(item.body)}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

            </div>
        </PageLayout>
    );
}

export default ContactUs;
