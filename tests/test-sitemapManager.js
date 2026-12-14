const {
    parseSitemapContent
} = require("../src/sitemapManager");

const urlsetXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url>
        <loc>https://example.com/</loc>
    </url>
    <url>
        <loc>https://example.com/products/</loc>
    </url>
</urlset>`;

const indexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <sitemap>
        <loc>https://example.com/sitemap-pages.xml</loc>
    </sitemap>
    <sitemap>
        <loc>https://example.com/sitemap-products.xml</loc>
    </sitemap>
</sitemapindex>`;

console.log("TEST 1: Parse sitemap URL set");

const urlsetResult = parseSitemapContent(urlsetXml);

console.log("Type:", urlsetResult.type);
console.log("URLs:", urlsetResult.urls);

console.log("\nTEST 2: Parse sitemap index");

const indexResult = parseSitemapContent(indexXml);

console.log("Type:", indexResult.type);
console.log("Sitemaps:", indexResult.sitemaps);

console.log("\nTEST 3: Reject non-HTTP URL");

const invalidXml = `
<urlset>
    <url>
        <loc>javascript:alert(1)</loc>
    </url>
    <url>
        <loc>https://example.com/safe-page</loc>
    </url>
</urlset>`;

const invalidResult = parseSitemapContent(invalidXml);

console.log("URLs:", invalidResult.urls);

console.log("\nTEST 4: Reject unsupported XML");

try {
    parseSitemapContent("<something></something>");
    console.log("Unexpected success");
} catch (error) {
    console.log("Correctly rejected:", error.message);
}