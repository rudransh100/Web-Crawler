const cheerio = require("cheerio");
function extractLinks(html) {
    if (typeof html !== "string") {
        throw new Error("HTML must be a string.");
    }

    const $ = cheerio.load(html);

    const links = [];

    $("a[href]").each((index, element) => {
        const href = $(element).attr("href");

        if (href && href.trim()) {
            links.push(href.trim());
        }
    });

    return links;
}

module.exports = { extractLinks };
