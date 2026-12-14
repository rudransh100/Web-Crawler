
const TRACKING_PARAMS = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "utm_id",
    "gclid",
    "fbclid"
];


function normalizeUrl(url, options = {}) {
    try {
        const parsed = new URL(url);

        if (
            parsed.protocol !== "http:" &&
            parsed.protocol !== "https:"
        ) {
            return null;
        }

        parsed.hash = "";

        if (
            (parsed.protocol === "https:" && parsed.port === "443") ||
            (parsed.protocol === "http:" && parsed.port === "80")
        ) {
            parsed.port = "";
        }

        
        const removeTrailingSlash =
            options.removeTrailingSlash !== false;

        if (
            removeTrailingSlash &&
            parsed.pathname.length > 1
        ) {
            parsed.pathname = parsed.pathname.replace(/\/+$/, "");
        }

        const trackingParams = new Set(
            TRACKING_PARAMS.map(param => param.toLowerCase())
        );

        for (const key of [...parsed.searchParams.keys()]) {
            if (trackingParams.has(key.toLowerCase())) {
                parsed.searchParams.delete(key);
            }
        }

   
        parsed.searchParams.sort();

        return parsed.href;

    } catch {
        return null;
    }
}

function resolveUrl(link, baseUrl) {
    try {
        const resolved = new URL(link, baseUrl);

        if (
            resolved.protocol !== "http:" &&
            resolved.protocol !== "https:"
        ) {
            return null;
        }

        resolved.hash = "";

        return resolved.href;

    } catch {
        return null;
    }
}

function isSameHost(url, startUrl) {
    try {
        const current = new URL(url);
        const start = new URL(startUrl);

        return current.hostname === start.hostname;

    } catch {
        return false;
    }
}

function getValidInternalUrl(link, baseUrl, startUrl) {
    const absoluteUrl = resolveUrl(link, baseUrl);

    if (!absoluteUrl) {
        return null;
    }

    if (!isSameHost(absoluteUrl, startUrl)) {
        return null;
    }

    return normalizeUrl(absoluteUrl);
}

module.exports = {
    resolveUrl,
    normalizeUrl,
    isSameHost,
    getValidInternalUrl
};
