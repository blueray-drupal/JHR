import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import PageLayout from "../../layout/page_layout/PageLayout";
import { useLanguage } from "../../context/LanguageContext";
import { parseDrupalMultipleNodes } from "../../utils/drupalParser";
import "./BasicPage.css";
import { drupalBaseUrl, siteJsonApiPath } from '../../services/api/drupalUrl';
import TranslationUnavailable from '../../components/translation/TranslationUnavailable';

function pagePath(item) {
    const raw = item?.field_link;
    let value = typeof raw === "string" ? raw : raw?.uri || raw?.url || "";
    value = String(value).replace(/^internal:/, "");
    if (/^https?:\/\//i.test(value)) {
        try {
            value = new URL(value).pathname;
        } catch {
            /* keep the original value */
        }
    }
    return value.split("?")[0].replace(/\/+$/, "").toLowerCase();
}

function BasicPage() {
    const location = useLocation();
    const { lang } = useLanguage();
    const baseUrl = drupalBaseUrl;
    const [page, setPage] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            setPage(null);
            try {
                const response = await fetch(siteJsonApiPath("/jsonapi/node/basic_page", lang));

                if (!response.ok) {
                    console.log(response.status);
                }

                const data = await response.json();
                const allPages = parseDrupalMultipleNodes(data, baseUrl, { keepAllLanguages: true });
                const current = location.pathname.replace(/\/+$/, "").toLowerCase();
                const match = allPages.find((item) => pagePath(item) === current) || null;

                if (match && match.visibleOnSite === false && lang === "en") {
                    setPage({ untranslated: true });
                } else {
                    setPage(match && match.visibleOnSite !== false ? match : null);
                }
            } catch (error) {
                console.log(error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [baseUrl, lang, location.pathname]);

    const body = page?.field_body1?.processed || page?.field_body1?.value || "";

    const breadcrumb = [
        { title: "الرئيسية", link: "/" },
        { title: page?.title || "", link: null },
    ];

    return (
        <PageLayout
            pageTitle={page?.title || ""}
            breadcrumb={breadcrumb}
            isLoading={loading}
            loadingType="content"
        >
            {page?.untranslated ? (
                <TranslationUnavailable />
            ) : (
                <div
                    className="basic-page-body"
                    dangerouslySetInnerHTML={{ __html: body }}
                />
            )}
        </PageLayout>
    );
}

export default BasicPage;
