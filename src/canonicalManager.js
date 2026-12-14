const cheerio = require("cheerio");

const {
    getValidInternalUrl
} = require("./urlManager");

function extractCanonicalUrl(html, pageUrl, startUrl = pageUrl) {
    if (typeof html !== "string") {
        return null;
    }

    const $ = cheerio.load(html);

    const canonicalLinks = $("head link[rel]").filter(
        (_, element) => {
            const rel = $(element).attr("rel") || "";

            return rel
                .toLowerCase()
                .split(/\s+/)
                .includes("canonical");
        }
    );

    if (canonicalLinks.length !== 1) {
        return null;
    }

    const canonicalHref = canonicalLinks.first().attr("href");

    if (!canonicalHref || !canonicalHref.trim()) {
        return null;
    }

    return getValidInternalUrl(
        canonicalHref.trim(),
        pageUrl,
        startUrl
    );
}

module.exports = {
    extractCanonicalUrl
};