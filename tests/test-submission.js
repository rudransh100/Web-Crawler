const assert = require("node:assert/strict");
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {runCrawler} = require("../src/runCrawler");
const {detectBlock} = require("../src/blockDetector");
const config = require("../config/config.json");
(async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "crawler-"));
    const hits = [];
    const server = http.createServer((req, res) => {
        hits.push(req.url);
        res.setHeader("Content-Type", "text/html");
        if (req.url === "/robots.txt") return res.end("User-agent: *\nDisallow: /private");
        if (req.url === "/sitemap.xml") {
            res.statusCode = 404;
            return res.end("missing");
        }
        if (req.url === "/") return res.end('<a href="/a">a</a><a href="/b">b</a><a href="/private">private</a>');
        res.end("<h1>Same content</h1>");
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    try {
        const opts = {
            startUrl: `http://127.0.0.1:${server.address().port}/`,
            outputDirectory: out,
            delay: 5,
            maxPages: 1,
        };
        let r = await runCrawler(opts, config);
        assert.equal(r.pages_saved, 1);
        r = await runCrawler({...opts, resume: true, maxPages: 10}, config);
        assert.equal(r.pages_saved, 2);
        assert.equal(r.duplicates, 1);
        assert.equal(r.disallowed, 1);
        assert.equal(hits.filter((x) => x === "/").length, 1);
        assert.ok(!hits.includes("/private"));
        assert.equal(r.total_requests, hits.length);
        assert.ok(detectBlock({status: 200, data: "<title>Just a moment</title>"}));
        console.log("Submission smoke test passed");
    } finally {
        server.close();
        fs.rmSync(out, {recursive: true, force: true});
    }
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
