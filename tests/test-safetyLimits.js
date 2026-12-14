
const http = require("node:http");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { crawlWebsite } = require("../src/crawler");

const requestedUrls = [];

const server = http.createServer((req, res) => {
    requestedUrls.push(req.url);

    // Allow crawling.
    if (req.url === "/robots.txt") {
        res.writeHead(200, {
            "Content-Type": "text/plain"
        });

        res.end("User-agent: *\nAllow: /");
        return;
    }

    // Home page containing 10 unique links.
    if (req.url === "/") {
        const links = Array.from(
            { length: 10 },
            (_, index) => {
                const number = index + 1;

                return `
                    <a href="/page-${number}">
                        Page ${number}
                    </a>
                `;
            }
        ).join("");

        res.writeHead(200, {
            "Content-Type": "text/html"
        });

        res.end(`
            <html>
                <body>
                    <h1>Home Page</h1>
                    ${links}
                </body>
            </html>
        `);

        return;
    }

    // Each page contains different content.
    if (/^\/page-\d+$/.test(req.url)) {
        res.writeHead(200, {
            "Content-Type": "text/html"
        });

        res.end(`
            <html>
                <body>
                    <h1>${req.url}</h1>
                </body>
            </html>
        `);

        return;
    }

    // Home page containing duplicate pages.
    if (req.url === "/duplicates") {
        const links = Array.from(
            { length: 10 },
            (_, index) =>
                `<a href="/duplicate-${index + 1}">
                    Duplicate
                </a>`
        ).join("");

        res.writeHead(200, {
            "Content-Type": "text/html"
        });

        res.end(`
            <html>
                <body>
                    <h1>Duplicate Test</h1>
                    ${links}
                </body>
            </html>
        `);

        return;
    }

    // All duplicate pages return identical HTML.
    if (/^\/duplicate-\d+$/.test(req.url)) {
        res.writeHead(200, {
            "Content-Type": "text/html"
        });

        res.end(`
            <html>
                <body>
                    <h1>Identical Content</h1>
                </body>
            </html>
        `);

        return;
    }

    // Page containing links to missing pages.
    if (req.url === "/errors") {
        res.writeHead(200, {
            "Content-Type": "text/html"
        });

        res.end(`
            <html>
                <body>
                    <a href="/missing-1">Missing 1</a>
                    <a href="/missing-2">Missing 2</a>
                    <a href="/missing-3">Missing 3</a>
                    <a href="/missing-4">Missing 4</a>
                </body>
            </html>
        `);

        return;
    }

    // Return 404 for all unknown URLs.
    res.writeHead(404, {
        "Content-Type": "text/plain"
    });

    res.end("Not Found");
});

/**
 * Counts page requests, excluding robots.txt.
 */
function getPageRequests() {
    return requestedUrls.filter(
        url => url !== "/robots.txt"
    );
}

async function runTests() {
    const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "crawler-safety-")
    );

    try {
        await new Promise((resolve, reject) => {
            server.once("error", reject);
            server.listen(0, "127.0.0.1", resolve);
        });

        const port = server.address().port;
        const baseUrl = `http://127.0.0.1:${port}`;

        console.log("\nLocal test server:", baseUrl);

        // Common crawler configuration.
        const commonOptions = {
            startUrl: `${baseUrl}/`,
            delay: 10,
            maxPages: 100,
            maxRequests: 100,
            maxQueueSize: 100
        };

        // TEST 1: Maximum page limit.
        requestedUrls.length = 0;

        const pageLimitResult = await crawlWebsite({
            ...commonOptions,
            maxPages: 3,
            outputDir: path.join(tempDir, "test-1")
        });

        assert.equal(pageLimitResult.length, 3);
        assert.equal(getPageRequests().length, 3);

        console.log("\nTEST 1: Maximum page limit - Passed");

        // TEST 2: Maximum request limit.
        requestedUrls.length = 0;

        const requestLimitResult = await crawlWebsite({
            ...commonOptions,
            maxRequests: 4,
            outputDir: path.join(tempDir, "test-2")
        });

        assert.equal(getPageRequests().length, 4);
        assert.equal(requestLimitResult.length, 4);

        console.log("\nTEST 2: Maximum request limit - Passed");

        // TEST 3: Duplicate pages count as requests.
        requestedUrls.length = 0;

        const duplicateResult = await crawlWebsite({
            ...commonOptions,
            startUrl: `${baseUrl}/duplicates`,
            maxRequests: 5,
            outputDir: path.join(tempDir, "test-3")
        });

        assert.equal(getPageRequests().length, 5);
        assert.equal(duplicateResult.length, 2);

        console.log("\nTEST 3: Duplicate request counting - Passed");

        // TEST 4: HTTP errors count as requests.
        requestedUrls.length = 0;

        const errorResult = await crawlWebsite({
            ...commonOptions,
            startUrl: `${baseUrl}/errors`,
            maxRequests: 3,
            outputDir: path.join(tempDir, "test-4")
        });

        assert.equal(getPageRequests().length, 3);
        assert.equal(errorResult.length, 1);

        console.log("\nTEST 4: Failed HTTP response counting - Passed");

        // TEST 5: Maximum queue size.
        requestedUrls.length = 0;

        const queueLimitResult = await crawlWebsite({
            ...commonOptions,
            maxQueueSize: 2,
            outputDir: path.join(tempDir, "test-5")
        });

        assert.equal(getPageRequests().length, 3);
        assert.equal(queueLimitResult.length, 3);

        assert.deepEqual(getPageRequests(), [
            "/",
            "/page-1",
            "/page-2"
        ]);

        console.log("\nTEST 5: Maximum queue size - Passed");

        // TEST 6: Invalid configuration.
        requestedUrls.length = 0;

        const invalidConfigurations = [
            { maxPages: 0 },
            { maxRequests: -1 },
            { maxQueueSize: 0 },
            { maxPages: 2.5 },
            { maxRequests: Infinity },
            { maxQueueSize: NaN }
        ];

        for (const invalidOptions of invalidConfigurations) {
            await assert.rejects(
                () => crawlWebsite({
                    ...commonOptions,
                    ...invalidOptions,
                    outputDir: path.join(tempDir, "test-6")
                }),
                /must be a positive integer/
            );
        }

        // Invalid configuration must not trigger requests.
        assert.equal(requestedUrls.length, 0);

        console.log("\nTEST 6: Invalid configuration - Passed");

        // TEST 7: Stop when queue is empty.
        requestedUrls.length = 0;

        const emptyQueueResult = await crawlWebsite({
            ...commonOptions,
            outputDir: path.join(tempDir, "test-7")
        });

        assert.equal(emptyQueueResult.length, 11);
        assert.equal(getPageRequests().length, 11);

        console.log("\nTEST 7: Empty queue termination - Passed");

        console.log("\nAll 7 safety limit tests passed!");

    } finally {
        if (server.listening) {
            await new Promise(
                resolve => server.close(resolve)
            );
        }

        fs.rmSync(tempDir, {
            recursive: true,
            force: true
        });
    }
}

runTests().catch(error => {
    console.error("\nSafety limit testing failed:");
    console.error(error);
    process.exitCode = 1;
});