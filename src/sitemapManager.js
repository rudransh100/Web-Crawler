const axios = require("axios");
const { XMLParser } = require("fast-xml-parser");

const parser = new XMLParser({
    ignoreAttributes: true,
    trimValues: true
});

function toArray(value) {
    if (value === undefined || value === null) {
        return [];
    }

    return Array.isArray(value) ? value : [value];
}

function getHttpUrls(locations) {
    return locations
        .map(location => {
            const value =
                typeof location === "string"
                    ? location
                    : location?.loc;

            if (typeof value !== "string" || !value.trim()) {
                return null;
            }

            try {
                const url = new URL(value.trim());

                if (!["http:", "https:"].includes(url.protocol)) {
                    return null;
                }

                return url.href;
            } catch {
                return null;
            }
        })
        .filter(Boolean);
}

function parseSitemapContent(xmlContent) {
    if (typeof xmlContent !== "string" || !xmlContent.trim()) {
        throw new Error("Sitemap XML content is required.");
    }

    const data = parser.parse(xmlContent);

    if (data.urlset) {
        const entries = toArray(data.urlset.url);
        const urls = getHttpUrls(entries);

        return {
            type: "urlset",
            urls
        };
    }

    if (data.sitemapindex) {
        const entries = toArray(data.sitemapindex.sitemap);
        const sitemaps = getHttpUrls(entries);

        return {
            type: "index",
            sitemaps
        };
    }

    throw new Error("Unsupported sitemap XML format.");
}

async function fetchSitemap(sitemapUrl, options = {}) {
    const url = new URL(sitemapUrl);

    if (!["http:", "https:"].includes(url.protocol)) {
        throw new Error("Only HTTP and HTTPS sitemaps are supported.");
    }

    const response = await axios.get(url.href, {
        timeout: options.timeout || 15000,
        headers: {
            "User-Agent": options.userAgent || "StudentWebsiteCrawler",
            "Accept": "application/xml,text/xml"
        },
        validateStatus: () => true,
        responseType: "text"
    });

    if (response.status !== 200) {
        throw new Error(
            `Sitemap request failed with HTTP ${response.status}`
        );
    }

    return response.data;
}

async function discoverSitemapUrls(sitemapUrl, options = {}) {
    const maxSitemaps = options.maxSitemaps || 20;

    const queue = [sitemapUrl];
    const visited = new Set();
    const pageUrls = new Set();
    const errors = [];

    while (queue.length > 0 && visited.size < maxSitemaps) {
        const currentSitemap = queue.shift();

        if (visited.has(currentSitemap)) {
            continue;
        }

        visited.add(currentSitemap);

        try {
            const xmlContent = await fetchSitemap(
                currentSitemap,
                options
            );

            const result = parseSitemapContent(xmlContent);

            if (result.type === "urlset") {
                result.urls.forEach(url => pageUrls.add(url));
            }

            if (result.type === "index") {
                result.sitemaps.forEach(url => {
                    if (!visited.has(url)) {
                        queue.push(url);
                    }
                });
            }

        } catch (error) {
            errors.push({
                sitemap: currentSitemap,
                message: error.message
            });
        }
    }

    return {
        urls: [...pageUrls],
        sitemapsVisited: [...visited],
        errors
    };
}

module.exports = {
    parseSitemapContent,
    fetchSitemap,
    discoverSitemapUrls
};