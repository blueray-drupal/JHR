import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { applyHead, resolveRouteMeta } from "../../utils/pageMeta";
import { fetchRouteRecord, routeKind, tagsFromNode } from "../../utils/routeMeta";

function normalizePath(pathname) {
    return pathname.replace(/\/+$/, "") || "/";
}

export default function RouteMeta() {
    const { pathname } = useLocation();

    useLayoutEffect(() => {
        const path = normalizePath(pathname);
        const fallback = resolveRouteMeta(path);
        const type = routeKind(path);
        applyHead({ ...fallback, path, type });

        let cancelled = false;
        fetchRouteRecord(path)
            .then((node) => {
                if (cancelled || !node) return;
                const tags = tagsFromNode(node, fallback);
                applyHead({ ...tags, path, type });
            })
            .catch(() => {
                /* The Arabic fallback already replaced the previous page. */
            });

        return () => {
            cancelled = true;
        };
    }, [pathname]);

    return null;
}
