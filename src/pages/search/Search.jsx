import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import PageLayout from "../../layout/page_layout/PageLayout";
import { searchSite } from "../../services/api/siteSearch";
import { useLanguage } from "../../context/LanguageContext";
import "./Search.css";

function Search() {
    const navigate = useNavigate();
    const { t, lang } = useLanguage();
    const [searchParams, setSearchParams] = useSearchParams();
    const initialQuery = searchParams.get("q") || "";

    const [inputValue, setInputValue] = useState(initialQuery);
    const [query, setQuery] = useState(initialQuery);
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(Boolean(initialQuery.trim()));
    const [searchError, setSearchError] = useState("");
    const [searchFailed, setSearchFailed] = useState(false);

    useEffect(() => {
        const nextQuery = searchParams.get("q") || "";
        setInputValue(nextQuery);
        setQuery(nextQuery);
    }, [searchParams]);

    useEffect(() => {
        let cancelled = false;

        const runSearch = async () => {
            const term = query.trim();
            if (!term) {
                setResults([]);
                setLoading(false);
                return;
            }

            setLoading(true);
            setSearchFailed(false);
            try {
                const items = await searchSite(term);
                if (!cancelled) setResults(items);
            } catch (error) {
                console.error("Search error:", error);
                if (!cancelled) {
                    setResults(Array.isArray(error.partialResults) ? error.partialResults : []);
                    setSearchFailed(true);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        runSearch();
        return () => {
            cancelled = true;
        };
    }, [query]);

    const handleSubmit = (event) => {
        event.preventDefault();
        const term = inputValue.trim();
        if (!term) {
            setSearchError("أدخل كلمة للبحث");
            setSearchFailed(false);
            setSearchParams({});
            setQuery("");
            setResults([]);
            document.getElementById("site-search-input")?.focus();
            return;
        }

        setSearchError("");
        setSearchFailed(false);
        setSearchParams({ q: term });
        setQuery(term);
    };

    const breadcrumb = [
        { title: "الرئيسية", link: "/" },
        { title: "البحث", link: null },
    ];

    return (
        <PageLayout
            pageTitle="البحث"
            breadcrumb={breadcrumb}
            isLoading={false}
            loadingType="content"
        >
            <div className="site-search-page">
                <form className="site-search-form" onSubmit={handleSubmit}>
                    <label htmlFor="site-search-input" className="site-search-label">
                        {t("ابحث في الموقع")}
                    </label>
                    <div className="site-search-row">
                        <input
                            id="site-search-input"
                            type="search"
                            className="site-search-input"
                            placeholder={t("اكتب كلمة البحث...")}
                            value={inputValue}
                            onChange={(e) => {
                                setInputValue(e.target.value);
                                if (searchError) setSearchError("");
                            }}
                            autoFocus
                            aria-invalid={searchError ? true : undefined}
                            aria-describedby={searchError ? "site-search-error" : undefined}
                        />
                        <button type="submit" className="site-search-submit">
                            {t("بحث")}
                        </button>
                    </div>
                </form>

                {searchError && (
                    <p id="site-search-error" className="site-search-status site-search-error" role="alert">
                        {t(searchError)}
                    </p>
                )}

                {loading && (
                    <p className="site-search-status" role="status">{t("جاري البحث...")}</p>
                )}

                {!loading && searchFailed && (
                    <p className="site-search-status site-search-error" role="alert">
                        {t("تعذر إتمام البحث. تحقق من الاتصال ثم أعد المحاولة.")}
                    </p>
                )}

                {!loading && !searchFailed && query.trim() && (
                    <p className="site-search-status">
                        {results.length > 0
                            ? (lang === "en"
                                ? `Found ${results.length} ${results.length === 1 ? "result" : "results"} for "${query.trim()}"`
                                : `تم العثور على ${results.length} نتيجة لـ "${query.trim()}"`)
                            : (lang === "en"
                                ? `No results for "${query.trim()}"`
                                : `لا توجد نتائج لـ "${query.trim()}"`)}
                    </p>
                )}

                {!loading && !query.trim() && (
                    <p className="site-search-status">
                        {t("أدخل كلمة للبحث في صفحات ومحتوى الموقع.")}
                    </p>
                )}

                {!loading && results.length > 0 && (
                    <ul className="site-search-results">
                        {results.map((item) => (
                            <li key={`${item.id}-${item.path}`} className="site-search-result">
                                <div className="site-search-result-top">
                                    <span className="site-search-badge">{t(item.badge)}</span>
                                    <Link to={item.path} className="site-search-title">
                                        {t(item.title)}
                                    </Link>
                                </div>
                                {t(item.description) ? (
                                    <p className="site-search-description">{t(item.description)}</p>
                                ) : null}
                                <button
                                    type="button"
                                    className="site-search-open"
                                    onClick={() => navigate(item.path)}
                                >
                                    {t("عرض النتيجة")}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </PageLayout>
    );
}

export default Search;
