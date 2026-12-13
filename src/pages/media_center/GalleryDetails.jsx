import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import PageLayout from "../../layout/page_layout/PageLayout";
import { useLanguage } from '../../context/LanguageContext';
import "./Gallery.css";

function imageSource(item) {
    if (!item) return '';
    if (typeof item === 'string') return item;
    return item.url || item.src || '';
}

function GalleryDetails() {
    const location = useLocation();
    const { t } = useLanguage();
    const [activeIndex, setActiveIndex] = useState(null);
    const dialogRef = useRef(null);
    const triggerRef = useRef(null);

    // استقبال بيانات الألبوم المحدد من الـ state
    const album = location.state?.albumData || {
        title: "معرض صور محطة عمان الكبرى",
        images: Array(8).fill("../../../assets/slider.png") // Fallback في حال التحديث المباشر
    };
    const breadcrumb = [
        { title: "الرئيسية", link: "/" },
        { title: "المركز الإعلامي", link: "/media-center" },
        // { title: "ألبوم الصور", link: "/gallery" },
        { title: album.title, link: null },
    ];

    const photos = Array.isArray(album.field_media_gallery) ? album.field_media_gallery : [];
    const activeSrc = activeIndex == null ? '' : imageSource(photos[activeIndex]);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (activeIndex == null || !dialog) return undefined;
        if (!dialog.open) dialog.showModal();
        dialog.querySelector('.gallery-lightbox-close')?.focus();
        return undefined;
    }, [activeIndex]);

    const openImage = (index, trigger) => {
        triggerRef.current = trigger;
        setActiveIndex(index);
    };

    const closeImage = () => {
        dialogRef.current?.close();
    };

    const sidebarMenu = [
        { id: 1, title: "الأخبار", link: "/news" },
        { id: 2, title: "ألبوم الصور", link: "/gallery" },
        { id: 3, title: "الفعاليات", link: "/events" },
        { id: 4, title: "المؤتمرات", link: "/conferences" },
    ];

    return (
        <PageLayout
            pageTitle="المركز الإعلامي"
            breadcrumb={breadcrumb}
            sidebarTitle="المركز الإعلامي"
            sidebarItems={sidebarMenu}
        >


            <h3 className="album-details-title">{album.title}</h3>

            <div className="images-grid">
                {photos.map((imgSrc, index) => (
                    <button
                        key={index}
                        type="button"
                        className="gallery-image-card"
                        onClick={(event) => openImage(index, event.currentTarget)}
                        aria-label={`${t("تكبير الصورة")}: ${album.title} ${index + 1}`}
                    >
                        <img src={imageSource(imgSrc)} alt="" />
                    </button>
                ))}
            </div>

            {activeIndex != null && activeSrc && (
                <dialog
                    ref={dialogRef}
                    className="gallery-lightbox"
                    aria-label={album.title}
                    onClose={() => {
                        setActiveIndex(null);
                        const trigger = triggerRef.current;
                        window.requestAnimationFrame(() => trigger?.focus());
                    }}
                >
                    <button type="button" className="gallery-lightbox-close" onClick={closeImage}>
                        {t("إغلاق")}
                    </button>
                    <img src={activeSrc} alt={album.title || ''} />
                </dialog>
            )}
        </PageLayout>
    );
}

export default GalleryDetails;