import React, { useEffect, useState } from 'react';
import { fetchServices } from '../../services/api/servicesApi';
import { ServicesHomeSkeleton } from '../../components/skeleton/PageSkeletons';
import { useLanguage } from '../../context/LanguageContext';
import TranslationUnavailable from '../../components/translation/TranslationUnavailable';

const stripHtml = (html) => {
    if (!html) return '';
    return html.replace(/<[^>]*>/g, '').trim();
};

function Services() {
    const { t, lang } = useLanguage();
    const [section, setSection] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                const homeSection = await fetchServices('home');
                setSection(homeSection);
            } catch (error) {
                console.error('Error fetching home services:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, []);

    const servicesItems = (section?.files ?? []).filter((service) => t(service.title) || t(stripHtml(service.body)));
    const sectionTitle = t(section?.title) || t('خدماتنا');

    if (!loading && servicesItems.length === 0) {
        const missing = section?.untranslated || (lang === "en" && section?.files?.length > 0);
        if (!missing) return null;
        return (
            <section className="services-home">
                <div className="services-container">
                    <TranslationUnavailable />
                </div>
            </section>
        );
    }

    if (loading) {
        return (
            <section className="services-home">
                <div className="services-container">
                    <ServicesHomeSkeleton />
                </div>
            </section>
        );
    }

    return (
        <section className="services-home">
            <div className="services-container">
                <h2 className="services-title">{sectionTitle}</h2>
                <div className="service-cards">
                    {servicesItems.map((service) => (
                        <div className="service-card" key={service.id}>
                            <div className="service-icon">
                                {service.image && (
                                    <img src={service.image} alt={service.title} />
                                )}
                            </div>
                            <h3 className="service-card-title">{t(service.title)}</h3>
                            {t(stripHtml(service.body)) ? (
                                <p className="service-card-body">{t(stripHtml(service.body))}</p>
                            ) : null}
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}

export default Services;
