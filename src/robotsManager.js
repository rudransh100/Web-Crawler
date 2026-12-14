const axios = require("axios");
const robotsParser = require("robots-parser");

const DEFAULT_USER_AGENT = "StudentWebsiteCrawler";

function parseRobotsTxt(robotsUrl, content) {
    return robotsParser(robotsUrl, content);
}


async function loadRobotsTxt(startUrl, options = {}) {
    const userAgent = options.userAgent || DEFAULT_USER_AGENT;
    const websiteUrl = new URL(startUrl);
    const robotsUrl = new URL("/robots.txt", websiteUrl.origin).href;

    try {
        const response = await axios.get(robotsUrl, {
            timeout: options.timeout || 10000,
            headers: {
                "User-Agent": userAgent,
                "Accept": "text/plain"
            },
            validateStatus: () => true,
            responseType: "text"
        });

        // A 404 means no robots.txt file was found.
        if (response.status === 404) {
            return {
                robotsUrl,
                status: 404,
                available: false,
                canCrawl: true,
                rules: parseRobotsTxt(robotsUrl, ""),
                crawlDelay: null,
                sitemaps: []
            };
        }

        // Do not assume permission when the server denies
        // access or cannot reliably provide its rules.
        if (response.status !== 200) {
            return {
                robotsUrl,
                status: response.status,
                available: false,
                canCrawl: false,
                rules: null,
                crawlDelay: null,
                sitemaps: []
            };
        }

        const rules = parseRobotsTxt(robotsUrl, response.data);

        return {
            robotsUrl,
            status: response.status,
            available: true,
            canCrawl: true,
            rules,
            crawlDelay: rules.getCrawlDelay(userAgent) ?? null,
            sitemaps: rules.getSitemaps()
        };

    } catch (error) {
        return {
            robotsUrl,
            status: null,
            available: false,
            canCrawl: false,
            rules: null,
            crawlDelay: null,
            sitemaps: [],
            error: error.message
        };
    }
}

/**
 * Checks whether a URL is allowed by robots.txt.
 */
function isUrlAllowed(robotsData, url, userAgent = DEFAULT_USER_AGENT) {
    if (!robotsData || !robotsData.canCrawl || !robotsData.rules) {
        return false;
    }

    return robotsData.rules.isAllowed(url, userAgent) === true;
}

module.exports = {
    DEFAULT_USER_AGENT,
    parseRobotsTxt,
    loadRobotsTxt,
    isUrlAllowed
};