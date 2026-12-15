import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import TranslationUnavailable from '../../components/translation/TranslationUnavailable';
import './Home.css';
import aboutImage from '../../../assets/about.png';

function AboutHome() {
    const { t } = useLanguage();

    return (
        <section className="about-home-section">
            <div className="about-home-container">

                <div className="about-home-wrapper">
                    <h2 className="about-home-title">{t("نبذة عن المؤسسة")}</h2>
                    {(() => {
                        const paragraphs = [
                            "تأسست مؤسسة خط الحديد الحجازي في بداية القرن العشرين، وتعتبر من أهم المشاريع التاريخية في المنطقة. يمتد الخط من دمشق إلى المدينة المنورة، بطول يزيد عن 1300 كيلومتر، وكان يهدف إلى تسهيل رحلة الحج وربط أجزاء الدولة العثمانية.",
                            "اليوم، تعمل المؤسسة على الحفاظ على هذا التراث العريق وتطويره ليكون معلماً سياحياً وثقافياً يربط الماضي بالحاضر، مع توفير خدمات متنوعة للزوار والمهتمين بالتاريخ.",
                        ].map((paragraph) => t(paragraph)).filter(Boolean);
                        if (paragraphs.length === 0) return <TranslationUnavailable />;
                        return paragraphs.map((text) => (
                            <p className="about-home-body" key={text}>{text}</p>
                        ));
                    })()}
                    <Link to="/about" className="about-home-btn">
                        {t("المزيد عن المؤسسة")}
                    </Link>
                </div>
                <div className="about-image">
                    <img src={aboutImage} alt={t("نبذة عن المؤسسة - محطة عمان")} />
                </div>
            </div>
        </section>
    );
}

export default AboutHome;