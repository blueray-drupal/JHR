import React, { useMemo } from "react";
import { useLanguage } from "../../context/LanguageContext";
import "./pagination.css";

const getVisiblePages = (current, total, maxVisible = 5) => {
    if (total <= maxVisible) {
        return Array.from({ length: total }, (_, i) => i + 1);
    }

    const half = Math.floor(maxVisible / 2);
    let start = Math.max(1, current - half);
    let end = Math.min(total, start + maxVisible - 1);
    start = Math.max(1, end - maxVisible + 1);

    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
};

export default function Pagination({
    currentPage,
    totalPages,
    onPageChange,
    totalItems = 0,
}) {
    const { t, lang } = useLanguage();
    const pages = useMemo(
        () => getVisiblePages(currentPage, totalPages),
        [currentPage, totalPages]
    );

    if (totalPages <= 1) return null;

    return (
        <div className="pagination-container">
            <span className="pagination-info">
                {lang === "en"
                    ? `Page ${currentPage} of ${totalPages}`
                    : `صفحة ${currentPage} من ${totalPages}`}
                {totalItems > 0 ? ` (${totalItems})` : ""}
            </span>
            <div className="pagination-controls">
                <button
                    type="button"
                    className="page-nav-btn"
                    onClick={() => onPageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    aria-label={t("الصفحة السابقة")}
                >
                    <span aria-hidden="true">&lsaquo;</span>
                </button>

                {pages[0] > 1 && (
                    <>
                        <button
                            type="button"
                            className="page-num-btn"
                            onClick={() => onPageChange(1)}
                            aria-label={lang === "en" ? "Page 1" : "صفحة 1"}
                            aria-current={currentPage === 1 ? "page" : undefined}
                        >
                            1
                        </button>
                        {pages[0] > 2 && <span className="pagination-ellipsis">…</span>}
                    </>
                )}

                {pages.map((page) => (
                    <button
                        key={page}
                        type="button"
                        className={`page-num-btn ${page === currentPage ? "active" : ""}`}
                        onClick={() => onPageChange(page)}
                        aria-label={lang === "en" ? `Page ${page}` : `صفحة ${page}`}
                        aria-current={page === currentPage ? "page" : undefined}
                    >
                        {page}
                    </button>
                ))}

                {pages[pages.length - 1] < totalPages && (
                    <>
                        {pages[pages.length - 1] < totalPages - 1 && (
                            <span className="pagination-ellipsis">…</span>
                        )}
                        <button
                            type="button"
                            className="page-num-btn"
                            onClick={() => onPageChange(totalPages)}
                            aria-label={lang === "en" ? `Page ${totalPages}` : `صفحة ${totalPages}`}
                            aria-current={currentPage === totalPages ? "page" : undefined}
                        >
                            {totalPages}
                        </button>
                    </>
                )}

                <button
                    type="button"
                    className="page-nav-btn"
                    onClick={() => onPageChange(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    aria-label={t("الصفحة التالية")}
                >
                    <span aria-hidden="true">&rsaquo;</span>
                </button>
            </div>
        </div>
    );
}
