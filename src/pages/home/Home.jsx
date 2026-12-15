import React, { useEffect, useState } from 'react';
import NewsTicker from './NewsTicker';
import AboutHome from './AboutHome';
import Services from './Services';
import Facts from './Facts';
import LatestNews from './LatestNews';
import Slider from './slider';
import ExploreSection from './ExploreSection';
import { fetchMediaCenterNews } from '../../services/api/mediaCenterApi';
import { takeFormConfirmation } from '../../utils/formConfirmation';
import './home.css';

function Home() {
    const [news, setNews] = useState([]);
    const [confirmation, setConfirmation] = useState(null);

    useEffect(() => {
        setConfirmation(takeFormConfirmation());
    }, []);

    useEffect(() => {
        if (!confirmation) return undefined;
        document.getElementById('home-form-confirmation')?.focus();
        return undefined;
    }, [confirmation]);

    useEffect(() => {
        const loadNews = async () => {
            try {
                const items = await fetchMediaCenterNews();
                setNews(items);
            } catch (error) {
                console.error('Error fetching home news:', error);
            }
        };

        loadNews();
    }, []);

    return (
        <>
            {confirmation && (
                <div
                    id="home-form-confirmation"
                    className="home-form-confirmation"
                    role="status"
                    tabIndex={-1}
                >
                    <p className="home-form-confirmation-title">{confirmation.message}</p>
                    {confirmation.detail ? <p>{confirmation.detail}</p> : null}
                    {confirmation.reference ? (
                        <p>{confirmation.referenceLabel}: {confirmation.reference}</p>
                    ) : null}
                </div>
            )}
            <Slider />
            <NewsTicker newsItems={news} />
            <AboutHome />
            <Services />
            <Facts />
            <LatestNews newsData={news} />
            <ExploreSection />
        </>
    );
}

export default Home;
