
const http = require("node:http");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { crawlWebsite } = require("../src/crawler");

const requestedUrls = [];

// Both duplicate pages return identical HTML.
const duplicateHtml = `
<html>
    <head>
        <link rel="canonical" href="/original">
    </head>
    <body>
        <h1>Original product page</h1>
        <a href="details">Details</a>
    </body>
</html>
`;

const server = http.createServer((req, res) => {
    requestedUrls.push(req.url);

    if (req.url === "/robots.txt") {
        res.writeHead(200, {
            "Content-Type": "text/plain"
        });

        res.end("User-agent: *\nAllow: /");
        return;
    }

    const pages = {
        "/": `
            <html>
                <body>
                    <h1>Home Page</h1>

                    <a href="/original">Original</a>
                    <a href="/copy/duplicate">Duplicate</a>
                    <a href="/products?page=2">Valid page</a>
                    <a href="/products?page=9999">Pagination trap</a>
                    <a href="/shop/shop/shop/shop">Path trap</a>
                    <a href="/calendar?year=2026">2026</a>
                    <a href="/calendar?year=2027">2027</a>
                    <a href="/calendar?year=2028">2028</a>
                    <a href="/calendar?year=2029">2029</a>
                </body>
            </html>
        `,

        "/original": duplicateHtml,
        "/copy/duplicate": duplicateHtml,

        "/details": "<html><body>Original details</body></html>",

        "/copy/details": "<html><body>Copy details</body></html>",

        "/products?page=2": "<html><body>Products page 2</body></html>",

        "/calendar?year=2026": "<html><body>Calendar 2026</body></html>",

        "/calendar?year=2027": "<html><body>Calendar 2027</body></html>",

        "/calendar?year=2028": "<html><body>Calendar 2028</body></html>"
    };

    if (Object.hasOwn(pages, req.url)) {
        res.writeHead(200, {
            "Content-Type": "text/html"
        });

        res.end(pages[req.url]);
    } else {
        res.writeHead(404, {
            "Content-Type": "text/plain"
        });

        res.end("Not found");
    }
});

async function runTests() {
    const outputDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "crawler-phase4-")
    );

    try {
        // Port 0 lets the operating system select a free port.
        await new Promise((resolve, reject) => {
            server.once("error", reject);
            server.listen(0, "127.0.0.1", resolve);
        });

        const port = server.address().port;
        const startUrl = `http://127.0.0.1:${port}/`;

        console.log("\nLocal test server:", startUrl);

        const pages = await crawlWebsite({
            startUrl,
            maxPages: 20,
            delay: 10,
            outputDir,
            trapLimits: {
                maxVariantsPerPath: 3
            }
        });

        const savedUrls = pages.map(page => page.url);

        // TEST 1: Normal page is saved.
        assert.ok(savedUrls.includes(startUrl));

        console.log("\nTEST 1: Normal page crawling - Passed");

        // TEST 2: Original page is saved.
        const original = pages.find(
            page => page.url === `${startUrl}original`
        );

        assert.ok(original);

        console.log("TEST 2: Original page saved - Passed");

        // TEST 3: Duplicate page is fetched but not saved.
        assert.ok(
            requestedUrls.includes("/copy/duplicate")
        );

        assert.ok(
            !savedUrls.includes(`${startUrl}copy/duplicate`)
        );

        console.log("TEST 3: Duplicate content skipped - Passed");

        // TEST 4: Canonical metadata is stored.
        assert.equal(
            original.canonicalUrl,
            `${startUrl}original`
        );

        console.log("TEST 4: Canonical metadata - Passed");

        // TEST 5: SHA-256 hash is stored.
        assert.match(
            original.contentHash,
            /^[a-f0-9]{64}$/
        );

        console.log("TEST 5: Content hash metadata - Passed");

        // TEST 6: Excessive pagination is never requested.
        assert.ok(
            !requestedUrls.includes("/products?page=9999")
        );

        console.log("TEST 6: Pagination trap rejected - Passed");

        // TEST 7: Repeated path trap is never requested.
        assert.ok(
            !requestedUrls.includes("/shop/shop/shop/shop")
        );

        console.log("TEST 7: Repeated path trap rejected - Passed");

        // TEST 8: Legitimate pagination still works.
        assert.ok(
            savedUrls.includes(`${startUrl}products?page=2`)
        );

        console.log("TEST 8: Valid pagination accepted - Passed");

        // TEST 9: Calendar variants are limited.
        for (let year = 2026; year <= 2028; year++) {
            assert.ok(
                savedUrls.includes(
                    `${startUrl}calendar?year=${year}`
                )
            );
        }

        assert.ok(
            !requestedUrls.includes("/calendar?year=2029")
        );

        console.log("TEST 9: Path variant limit - Passed");

        // TEST 10: Links from duplicate pages are discovered.
        assert.ok(
            savedUrls.includes(`${startUrl}details`)
        );

        assert.ok(
            savedUrls.includes(`${startUrl}copy/details`)
        );

        console.log("TEST 10: Duplicate page link discovery - Passed");

        // TEST 11: Correct number of unique HTML files.
        const files = fs.readdirSync(outputDir)
            .filter(file => file.endsWith(".html"));

        assert.equal(pages.length, 8);
        assert.equal(files.length, pages.length);

        console.log("TEST 11: Unique HTML files - Passed");

        console.log("\nAll 11 Phase 4 integration tests passed!");

    } finally {
        if (server.listening) {
            await new Promise(resolve => server.close(resolve));
        }

        fs.rmSync(outputDir, {
            recursive: true,
            force: true
        });
    }
}

runTests().catch(error => {
    console.error("\nIntegration test failed:");
    console.error(error);
    process.exitCode = 1;
});
