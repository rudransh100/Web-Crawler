const http = require("http");

const {
    discoverSitemapUrls
} = require("../src/sitemapManager");

const sitemapIndex = `<?xml version="1.0"?>
<sitemapindex>
    <sitemap>
        <loc>http://127.0.0.1:3000/sitemap-pages.xml</loc>
    </sitemap>
    <sitemap>
        <loc>http://127.0.0.1:3000/sitemap-products.xml</loc>
    </sitemap>
    <sitemap>
    <loc>http://127.0.0.1:3000/sitemap-pages.xml</loc>
</sitemap>
</sitemapindex>`;

const pagesSitemap = `<?xml version="1.0"?>
<urlset>
    <url>
        <loc>http://localhost:3000/</loc>
    </url>
    <url>
        <loc>http://localhost:3000/about</loc>
    </url>
</urlset>`;

const productsSitemap = `<?xml version="1.0"?>
<urlset>
    <url>
        <loc>http://localhost:3000/products</loc>
    </url>
</urlset>`;

async function main() {
    const server = http.createServer((req, res) => {
        res.setHeader("Content-Type", "application/xml");

        if (req.url === "/sitemap.xml") {
            res.end(sitemapIndex);
        } else if (req.url === "/sitemap-pages.xml") {
            res.end(pagesSitemap);
        } else if (req.url === "/sitemap-products.xml") {
            res.end(productsSitemap);
        } else {
            res.statusCode = 404;
            res.end("Not Found");
        }
    });

    await new Promise(resolve => {
        server.listen(3000, "127.0.0.1", resolve);
    });

    try {
        console.log("Testing complete sitemap discovery...\n");

        const result = await discoverSitemapUrls(
            "http://127.0.0.1:3000/sitemap.xml"
        );

        console.log("Discovered page URLs:", result.urls);
        console.log("Sitemaps visited:", result.sitemapsVisited);
        console.log("Errors:", result.errors);

        console.log("\nTotal pages:", result.urls.length);
        console.log("Total sitemaps:", result.sitemapsVisited.length);

    } catch (error) {
        console.error("Test failed:", error.message);
    } finally {
        server.close();
    }
}

main();