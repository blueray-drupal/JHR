import { React, useEffect, useState } from "react";
import PageLayout from "../../layout/page_layout/PageLayout";
import "../info_center/InfoCenter.css";
import { parseDrupalMultipleNodes } from '../../utils/drupalParser';
import { drupalBaseUrl } from '../../services/api/drupalUrl';
import FileSize from '../../components/fileSize/FileSize';
import { useLanguage } from '../../context/LanguageContext';
import TranslationUnavailable from '../../components/translation/TranslationUnavailable';
import EmptyContent from '../../components/emptyContent/EmptyContent';



function Regulations() {
    const { t } = useLanguage();
    const baseUrl = drupalBaseUrl;
    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                const response = await fetch(`${baseUrl}/jsonapi/node/legislation?include=field_files,field_files.field_file`);


                if (!response.ok) {
                    console.log(response.status)
                }

                const data = await response.json()
                const allFiles = parseDrupalMultipleNodes(data, baseUrl)

                const filteredFiles = allFiles.filter(
                    file => file.field_classification === "regulations"
                )
                const sectionFiles = filteredFiles[0]?.files;
                setFiles(Array.isArray(sectionFiles) ? sectionFiles : []);




            }
            catch (error) {
                console.log(error)
            } finally {
                setLoading(false);
            }
        }
        fetchData()
    }, [])

    const sidebarMenu = [
        { id: 1, title: "القوانين", link: "/legislations/laws" },
        { id: 2, title: "الأنظمة", link: "/legislations/regulations" },
    ];

    const breadcrumb = [
        { title: "الرئيسية", link: "/" },
        { title: "التشريعات", link: "/legislations/laws" },
        { title: "الأنظمة", link: null },
    ];

    return (
        <PageLayout
            pageTitle="التشريعات"
            breadcrumb={breadcrumb}
            sidebarTitle="التشريعات"
            sidebarItems={sidebarMenu}
            isLoading={loading}
            loadingType="files"
        >
            <div className="info-center-container">
                {files.length === 0 ? (
                    files.untranslated ? <TranslationUnavailable /> : <EmptyContent />
                ) : (
                <div className="reports-table-container">
                    <table className="reports-table">
                        <thead>
                            <tr>
                                <th className="col-file-name">{t("اسم الملف")}</th>
                                <th className="col-type">{t("النوع")}</th>
                                <th className="col-size">{t("الحجم")}</th>
                                <th className="col-action">{t("عرض وتحميل")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {files.map((item) => (
                                <tr key={item.id}>
                                    <td className="col-file-name">
                                        <div className="file-info">
                                            <span className="file-title">{item.title}</span>
                                            <span className="file-subtitle">{item.date}</span>
                                        </div>
                                    </td>
                                    <td className="col-type">
                                        <span>
                                            {item.file.filemime.split("/")[1] == "pdf" ? (
                                                <img
                                                    src="/PdfIcon.svg"
                                                    alt="PDF"
                                                    className="pdf-icon-badge"
                                                    width="36"
                                                    height="40"
                                                />
                                            ) : (
                                                <span className="pdf-icon-badge pdf-icon-badge--docs">DOCS</span>
                                            )}
                                        </span>
                                    </td>
                                    <td className="col-size">
                                        <FileSize bytes={item.file.filesize} className="file-size" />
                                    </td>
                                    <td className="col-action">
                                        <a
                                            href={item.file.url}
                                            download
                                            className="table-download-btn"
                                            title={t("تحميل")}
                                            target="_blank"
                                        >
                                            <svg
                                                width="18"
                                                height="18"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="2"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            >
                                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                                <polyline points="7 10 12 15 17 10" />
                                                <line x1="12" y1="15" x2="12" y2="3" />
                                            </svg>
                                        </a>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                )}
            </div>
        </PageLayout>
    );
}

export default Regulations;