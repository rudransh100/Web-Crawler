
const http = require("node:http");
const assert = require("node:assert/strict");

const {
    fetchPage,
    DEFAULT_TIMEOUT
} = require("../src/fetcher");

const server = http.createServer((req, res) => {

    // Fast endpoint.
    if (req.url === "/fast") {
        res.writeHead(200, {
            "Content-Type": "text/html"
        });

        res.end("<html><body>Fast response</body></html>");
        return;
    }

    // Deliberately slow endpoint.
    if (req.url === "/slow") {
        const timer = setTimeout(() => {
            res.writeHead(200, {
                "Content-Type": "text/html"
            });

            res.end("<html><body>Slow response</body></html>");
        }, 2500);

        // Clean up if the client disconnects.
        res.once("close", () => {
            clearTimeout(timer);
        });

        return;
    }

    res.writeHead(404);
    res.end("Not Found");
});

async function runTests() {
    try {
        await new Promise((resolve, reject) => {
            server.once("error", reject);
            server.listen(0, "127.0.0.1", resolve);
        });

        const port = server.address().port;
        const baseUrl = `http://127.0.0.1:${port}`;

        console.log("Local test server:", baseUrl);

        // TEST 1: Default timeout configuration.
        assert.equal(DEFAULT_TIMEOUT, 15000);

        console.log("\nTEST 1: Default timeout - Passed");

        // TEST 2: Successful fast response.
        const fastResponse = await fetchPage(
            `${baseUrl}/fast`,
            { timeout: 2000 }
        );

        assert.equal(fastResponse.status, 200);
        assert.ok(fastResponse.data.includes("Fast response"));

        console.log("TEST 2: Fast response - Passed");

        // TEST 3: Timeout detection.
        await assert.rejects(
            () => fetchPage(
                `${baseUrl}/slow`,
                { timeout: 500 }
            ),
            error => {
                assert.equal(error.isTimeout, true);
                return true;
            }
        );

        console.log("TEST 3: Timeout detection - Passed");

        // TEST 4: Original error preservation.
        await assert.rejects(
            () => fetchPage(
                `${baseUrl}/slow`,
                { timeout: 500 }
            ),
            error => {
                assert.ok(
                    ["ECONNABORTED", "ETIMEDOUT"]
                        .includes(error.code)
                );

                assert.ok(error.cause);
                assert.equal(error.cause.code, error.code);

                return true;
            }
        );

        console.log("TEST 4: Error preservation - Passed");

        // TEST 5: Invalid timeout configuration.
        const invalidTimeouts = [
            0,
            -100,
            2.5,
            Infinity,
            NaN,
            "5000"
        ];

        for (const timeout of invalidTimeouts) {
            await assert.rejects(
                () => fetchPage(
                    `${baseUrl}/fast`,
                    { timeout }
                ),
                /Timeout must be a positive integer/
            );
        }

        console.log("TEST 5: Invalid timeout values - Passed");

        // TEST 6: Slow response with sufficient timeout.
        const slowResponse = await fetchPage(
            `${baseUrl}/slow`,
            { timeout: 5000 }
        );

        assert.equal(slowResponse.status, 200);
        assert.ok(slowResponse.data.includes("Slow response"));

        console.log("TEST 6: Sufficient timeout - Passed");

        // TEST 7: HTTP errors remain inspectable.
        const notFoundResponse = await fetchPage(
            `${baseUrl}/missing`
        );

        assert.equal(notFoundResponse.status, 404);

        console.log("TEST 7: HTTP status handling - Passed");

        console.log("\nAll 7 fetcher timeout tests passed!");

    } finally {
        if (server.listening) {
            await new Promise(
                resolve => server.close(resolve)
            );
        }
    }
}

runTests().catch(error => {
    console.error("\nFetcher timeout testing failed:");
    console.error(error);
    process.exitCode = 1;
});
