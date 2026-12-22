import React, { useEffect, useState } from "react";
import PageLayout from "../../layout/page_layout/PageLayout";
import { parseDrupalMultipleNodes } from "../../utils/drupalParser";
import "./Faq.css";
import { drupalBaseUrl } from '../../services/api/drupalUrl';
import TranslationUnavailable from "../../components/translation/TranslationUnavailable";
import EmptyContent from "../../components/emptyContent/EmptyContent";

function answerMarkup(answer) {
    if (answer == null) return "";
    if (typeof answer === "string") return answer;
    return answer.processed || answer.value || "";
}

function Faq() {
    const baseUrl = drupalBaseUrl;
    const [questions, setQuestions] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                const response = await fetch(`${baseUrl}/jsonapi/node/faq`);

                if (!response.ok) {
                    console.log(response.status);
                }

                const data = await response.json();
                setQuestions(parseDrupalMultipleNodes(data, baseUrl));
            } catch (error) {
                console.log(error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [baseUrl]);

    const breadcrumb = [
        { title: "الرئيسية", link: "/" },
        { title: "الأسئلة الأكثر تكراراً", link: null },
    ];

    return (
        <PageLayout
            pageTitle="الأسئلة الأكثر تكراراً"
            breadcrumb={breadcrumb}
            isLoading={loading}
            loadingType="faq"
        >
            <div className="faq-container">
                {questions.length === 0 && (
                    questions.untranslated ? <TranslationUnavailable /> : <EmptyContent />
                )}
                {questions.map((question) => (
                    <section key={question.id} className="faq-item">
                        <h2 className="faq-question">{question.title}</h2>
                        <div className="faq-answers">
                            {(question.field_multiple_body || []).map((answer, index) => {
                                const markup = answerMarkup(answer);
                                const hasMarkup = /<[a-z][\s\S]*>/i.test(markup);
                                return hasMarkup ? (
                                    <div
                                        key={index}
                                        className="faq-answer"
                                        dangerouslySetInnerHTML={{ __html: markup }}
                                    />
                                ) : (
                                    <p key={index} className="faq-answer">{markup}</p>
                                );
                            })}
                        </div>
                    </section>
                ))}
            </div>
        </PageLayout>
    );
}

export default Faq;
