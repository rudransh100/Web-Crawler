const fs = require("fs");
const path = require("path");
const axios = require("axios");
const {openDatabase} = require("./database");
const {writeReport} = require("./reportManager");
const {parseRobotsTxt} = require("./robotsManager");
const {parseSitemapContent} = require("./sitemapManager");
const {extractLinks} = require("./parser");
const {extractCanonicalUrl} = require("./canonicalManager");
const {generateContentHash} = require("./duplicateManager");
const {createTrapManager} = require("./trapManager");
const {createRateLimiter} = require("./rateLimiter");
const {executeWithRetry, parseRetryAfter, getRetryAfterHeader} = require("./retryManager");
const {detectBlock} = require("./blockDetector");

async function runCrawler(options, config) {
    const start = new URL(options.startUrl);
    const out = options.outputDirectory;
    const pages = path.join(out, "pages");
    const dbFile = path.join(out, "state.db");
    if (!options.resume && fs.existsSync(dbFile))
        throw new Error("Output already contains a crawl. Use --resume or a new --out directory.");
    fs.mkdirSync(pages, {recursive: true});
    const db = openDatabase(dbFile);
    const started = Date.now();
    const limiter = createRateLimiter({minInterval: options.delay});
    const traps = createTrapManager();
    const agent = config.http.userAgent;
    const method = config.fetchMethods.preferred || "HTTP";
    const proxyType = config.proxies.enabled ? config.proxies.selected || "NONE" : "NONE";
    const proxyConfig = config.proxies.types[proxyType];
    let stopped = false,
        reason = "QUEUE_EMPTY",
        rules = null;
    let browser;
    const patterns = config.targetedMode.products.urlPatterns;
    const isProduct = (url) => patterns.some((p) => new URL(url).pathname.includes(p));
    const allowed = (url) => rules && rules.isAllowed(url, agent) === true;
    const normalize = (value, base) => {
        try {
            const u = new URL(value, base);
            if (u.origin !== start.origin || u.username || u.password) return null;
            u.hash = "";
            return u.href;
        } catch {
            return null;
        }
    };
    function finish(url, outcome, data = {}) {
        const record = {
            url,
            final_url: url,
            canonical_url: url,
            status: null,
            outcome,
            fetch_method: method,
            proxy_type: proxyType,
            attempts: 0,
            bytes: 0,
            content_hash: null,
            fetched_at: null,
            ...data,
        };
        db.prepare("UPDATE urls SET state=?, record=? WHERE url=?").run(outcome, JSON.stringify(record), url);
    }
    function enqueue(value, base) {
        const url = normalize(value, base);
        if (!url) return;
        if (!db.prepare("INSERT OR IGNORE INTO urls VALUES (?, ?, NULL)").run(url, "PENDING").changes) return;
        const trap = traps.checkAndRegisterUrl(url);
        if (
            trap.isTrap ||
            [...new URL(url).searchParams.keys()].some((k) =>
                config.traps.blockedQueryParameters.includes(k.toLowerCase())
            )
        )
            finish(url, "TRAP_SKIPPED");
    }
    function stop(why) {
        stopped = true;
        reason = why;
    }
    async function request(url, robots = false) {
        await limiter.acquire(url);
        if (stopped) throw new Error("Host stopped");
        if (!robots && !allowed(url)) throw new Error("Disallowed");
        let bytes = 0;
        const actualMethod = robots ? "HTTP" : method;
        try {
            let response;
            if (actualMethod === "HEADLESS_BROWSER") {
                if (!browser) browser = await require("playwright").chromium.launch({headless: true});
                const context = await browser.newContext({
                    userAgent: agent,
                    serviceWorkers: "block",
                    ...(proxyType !== "NONE" ? {proxy: browserProxy()} : {}),
                });
                try {
                    const page = await context.newPage();
                    let first = true;
                    await page.route("**/*", (route) => {
                        if (first && route.request().url() === url && route.request().isNavigationRequest()) {
                            first = false;
                            return route.continue();
                        }
                        return route.abort();
                    });
                    const r = await page.goto(url, {waitUntil: "domcontentloaded", timeout: config.browser.timeout});
                    const raw = await r.body();
                    bytes = raw.length;
                    response = {
                        status: r.status(),
                        headers: await r.allHeaders(),
                        data: raw.toString("utf8"),
                        finalUrl: url,
                    };
                } finally {
                    await context.close();
                }
            } else {
                const r = await axios.get(url, {
                    timeout: config.http.timeout,
                    maxRedirects: 0,
                    maxContentLength: 20 * 1024 * 1024,
                    responseType: "arraybuffer",
                    validateStatus: () => true,
                    proxy: axiosProxy(),
                    headers: {
                        "User-Agent": agent,
                        Accept: "text/html,application/xhtml+xml,application/xml,text/plain,*/*",
                        ...(actualMethod === "BROWSER_LIKE_HTTP" ? {"Accept-Language": "en-US,en;q=0.9"} : {}),
                    },
                });
                bytes = r.data.length;
                response = {
                    status: r.status,
                    headers: r.headers,
                    data: Buffer.from(r.data).toString("utf8"),
                    finalUrl: url,
                };
            }
            if (detectBlock(response)) {
                const wait = parseRetryAfter(getRetryAfterHeader(response.headers));
                if (wait !== null) limiter.pauseHost(url, wait);
                stop("HOST_BLOCKED");
            }
            return {...response, bytes};
        } finally {
            db.prepare("INSERT INTO traffic VALUES (?,?,?)").run(actualMethod, proxyType, bytes);
        }
    }
    function axiosProxy() {
        if (proxyType === "NONE") return false;
        const p = new URL(proxyConfig.url);
        return {
            protocol: p.protocol.slice(0, -1),
            host: p.hostname,
            port: Number(p.port || (p.protocol === "https:" ? 443 : 80)),
            ...(p.username
                ? {auth: {username: decodeURIComponent(p.username), password: decodeURIComponent(p.password)}}
                : {}),
        };
    }
    function browserProxy() {
        const p = new URL(proxyConfig.url);
        return {server: p.origin, username: decodeURIComponent(p.username), password: decodeURIComponent(p.password)};
    }
    try {
        if (
            !["HTTP", "BROWSER_LIKE_HTTP", "HEADLESS_BROWSER"].includes(method) ||
            !proxyConfig ||
            (proxyType !== "NONE" && !proxyConfig.url)
        )
            throw new Error("Invalid fetch/proxy configuration");
        const identity = JSON.stringify([start.href, options.only || null]);
        const old = db.prepare("SELECT value FROM meta WHERE key='identity'").get();
        if (old && old.value !== identity) throw new Error("Resume requires the same start URL and target mode");
        db.prepare("INSERT OR IGNORE INTO meta VALUES ('identity',?)").run(identity);
        const previousBlock = db.prepare("SELECT value FROM meta WHERE key='blocked'").get();
        if (previousBlock) {
            stop("PREVIOUS_HOST_BLOCK");
            return writeReport(db, out, config, 0, reason);
        }
        for (const row of db.prepare("SELECT url FROM urls").all()) traps.checkAndRegisterUrl(row.url);
        enqueue(start.href, start.href);
        const robotsUrl = new URL("/robots.txt", start).href;
        const robot = await request(robotsUrl, true);
        if (!stopped && [200, 404].includes(robot.status)) {
            rules = parseRobotsTxt(robotsUrl, robot.status === 404 ? "" : robot.data);
            limiter.setHostInterval(start.href, Math.ceil((rules.getCrawlDelay(agent) || 0) * 1000));
        } else stop("ROBOTS_UNAVAILABLE");
        if (!stopped && !db.prepare("SELECT value FROM meta WHERE key='sitemaps_done'").get()) {
            const maps = rules.getSitemaps();
            if (!maps.length) maps.push(new URL("/sitemap.xml", start).href);
            const visited = new Set();
            while (maps.length && visited.size < 100 && !stopped) {
                const url = normalize(maps.shift(), start.href);
                if (!url || visited.has(url) || !allowed(url)) continue;
                visited.add(url);
                try {
                    const r = await request(url);
                    if (r.status !== 200 || stopped) continue;
                    const map = parseSitemapContent(r.data);
                    if (map.type === "index") maps.push(...map.sitemaps);
                    else for (const u of map.urls) enqueue(u, url);
                } catch (e) {
                    console.log("Sitemap:", e.message);
                }
            }
        }
        if (!stopped) db.prepare("INSERT OR IGNORE INTO meta VALUES ('sitemaps_done','yes')").run();
        let saved = db.prepare("SELECT COUNT(*) AS n FROM urls WHERE state='SAVED'").get().n;
        const hashes = new Set(
            db
            .prepare("SELECT record FROM urls WHERE state='SAVED'")
            .all()
            .map((r) => JSON.parse(r.record).content_hash)
        );
        let processed = 0;
        while (!stopped && saved < options.maxPages && processed < 100000) {
            const row = db.prepare("SELECT url FROM urls WHERE state='PENDING' ORDER BY rowid LIMIT 1").get();
            if (!row) break;
            const url = row.url;
            processed++;
            if (!allowed(url)) {
                finish(url, "DISALLOWED");
                continue;
            }
            let bytes = 0,
                attempts = 0,
                final = url,
                response;
            const visited = new Set([url]);
            try {
                const result = await executeWithRetry(
                    async () => {
                        if (stopped) throw new Error("Host stopped");
                        attempts++;
                        const r = await request(final);
                        bytes += r.bytes;
                        response = r;
                        // A detected challenge must never trigger a retry.
                        return detectBlock(r) ? {...r, status: 403} : r;
                    },
                    {
                        maxRetries: config.crawler.maxRetries,
                        retryDelay: config.crawler.retryBackoff,
                        retryRateLimited: false,
                    }
                );
                // Redirect targets are discovered separately and checked before fetching.
                if (response && response.status >= 300 && response.status < 400 && response.headers.location)
                    enqueue(response.headers.location, final);
                const data = {
                    final_url: final,
                    status: response?.status ?? null,
                    attempts,
                    bytes,
                    fetched_at: new Date().toISOString(),
                };
                if (stopped || result.requiresHostStop) {
                    finish(url, "BLOCKED", data);
                    stop("HOST_BLOCKED");
                    continue;
                }
                if (!result.success || !String(response.headers["content-type"] || "").includes("text/html")) {
                    finish(url, "FAILED", data);
                    continue;
                }
                const html = response.data;
                for (const link of extractLinks(html)) enqueue(link, final);
                data.canonical_url = extractCanonicalUrl(html, final, start.href) || final;
                data.content_hash = generateContentHash(html);
                if (options.only === "products" && !isProduct(url)) {
                    finish(url, "FAILED", {...data, content_hash: null});
                    continue;
                }
                if (hashes.has(data.content_hash)) {
                    finish(url, "DUPLICATE", data);
                    continue;
                }
                fs.writeFileSync(path.join(pages, generateContentHash(url) + ".html"), html);
                finish(url, "SAVED", data);
                hashes.add(data.content_hash);
                saved++;
                console.log(JSON.stringify({url, outcome: "SAVED", saved}));
            } catch (e) {
                finish(url, "FAILED", {attempts, bytes, fetched_at: new Date().toISOString()});
                console.error(e.message);
            }
        }
        if (!stopped && saved >= options.maxPages) reason = "MAX_PAGES_REACHED";
        if (!stopped && processed >= 100000) reason = "SAFETY_LIMIT";
        if (stopped) db.prepare("INSERT OR REPLACE INTO meta VALUES ('blocked',?)").run(reason);
        return writeReport(db, out, config, (Date.now() - started) / 1000, reason);
    } finally {
        if (browser) await browser.close();
        db.close();
    }
}
module.exports = {runCrawler};
