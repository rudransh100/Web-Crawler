const fs = require("fs");
const path = require("path");

const {fetchPage} = require("./fetcher");
const {extractLinks} = require("./parser");
const {getValidInternalUrl, normalizeUrl} = require("./urlManager");

const {DEFAULT_USER_AGENT, loadRobotsTxt, isUrlAllowed} = require("./robotsManager");
const {extractCanonicalUrl} = require("./canonicalManager");

const {discoverSitemapUrls} = require("./sitemapManager");

const {checkAndRegisterContent} = require("./duplicateManager");
const {createTrapManager} = require("./trapManager");

function sleep(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function crawlWebsite(options) {
    const {
        startUrl,
        maxPages = 10,
        delay = 1000,
        outputDir = "./output/pages",
        userAgent = DEFAULT_USER_AGENT,
        trapLimits = {},
        maxRequests = 500,
        maxQueueSize = 10000,
    } = options;
    const safetyLimits = {
        maxPages,
        maxRequests,
        maxQueueSize,
    };

    for (const [name, value] of Object.entries(safetyLimits)) {
        if (!Number.isSafeInteger(value) || value < 1) {
            throw new Error(`${name} must be a positive integer.`);
        }
    }

    if (!startUrl) {
        throw new Error("A starting URL is required.");
    }

    const normalizedStartUrl = normalizeUrl(startUrl);

    if (!normalizedStartUrl) {
        throw new Error("The starting URL is invalid.");
    }

    fs.mkdirSync(outputDir, {recursive: true});

    // Step 1: Load robots.txt.
    console.log("\nChecking robots.txt...");

    const robotsData = await loadRobotsTxt(normalizedStartUrl, {
        userAgent,
    });

    console.log("Robots.txt status:", robotsData.status ?? "Unavailable");

    if (!robotsData.canCrawl) {
        throw new Error("Cannot safely crawl because robots.txt rules are unavailable.");
    }

    console.log("Robots.txt rules loaded.");

    // Step 2: Calculate the effective crawl delay.
    const robotsDelayMs = Number(robotsData.crawlDelay || 0) * 1000;
    const effectiveDelay = Math.max(delay, robotsDelayMs);

    console.log("Configured delay:", delay, "ms");
    console.log("Robots crawl-delay:", robotsDelayMs, "ms");
    console.log("Effective delay:", effectiveDelay, "ms");

    // Step 3: Initialize crawling data structures.
    const queue = [];
    const seen = new Set();
    const seenContent = new Map();
    const crawledPages = [];

    const trapManager = createTrapManager(trapLimits);

    let skippedTraps = 0;
    let totalRequests = 0;
    let skippedQueueLimit = 0;

    function enqueueUrl(link, baseUrl) {
        const validUrl = getValidInternalUrl(link, baseUrl, normalizedStartUrl);

        if (!validUrl || seen.has(validUrl)) {
            return false;
        }

        // Prevent excessive memory usage.
        if (queue.length >= maxQueueSize) {
            skippedQueueLimit++;
            return false;
        }

        const trapResult = trapManager.checkAndRegisterUrl(validUrl);

        if (trapResult.isTrap) {
            skippedTraps++;

            console.log("Skipped crawler trap:", validUrl);
            console.log("Reason:", trapResult.reason);

            return false;
        }

        seen.add(validUrl);
        queue.push(validUrl);

        return true;
    }

    // Register the starting URL.
    if (!enqueueUrl(normalizedStartUrl, normalizedStartUrl)) {
        throw new Error("Starting URL rejected by crawler safety rules.");
    }

    if (robotsData.sitemaps.length > 0) {
        console.log("\nDiscovering sitemap URLs...");

        for (const sitemapUrl of robotsData.sitemaps) {
            console.log("Sitemap:", sitemapUrl);

            const sitemapResult = await discoverSitemapUrls(sitemapUrl, {userAgent});

            for (const pageUrl of sitemapResult.urls) {
                enqueueUrl(pageUrl, normalizedStartUrl);
            }

            for (const error of sitemapResult.errors) {
                console.log(`Sitemap warning: ${error.sitemap}: ${error.message}`);
            }
        }

        console.log("URLs discovered from sitemaps:", queue.length - 1);
    } else {
        console.log("\nNo sitemap URLs declared in robots.txt.");
    }

    // Step 5: Crawl pages using BFS.
    let lastRequestTime = 0;

    while (queue.length > 0 && crawledPages.length < maxPages && totalRequests < maxRequests) {
        const currentUrl = queue.shift();

        console.log(`\nChecking robots permission: ${currentUrl}`);

        if (!isUrlAllowed(robotsData, currentUrl, userAgent)) {
            console.log("Skipped: disallowed by robots.txt.");
            continue;
        }

        // Respect the effective delay between requests.
        const elapsed = Date.now() - lastRequestTime;
        const remainingDelay = effectiveDelay - elapsed;

        if (lastRequestTime > 0 && remainingDelay > 0) {
            await sleep(remainingDelay);
        }

        console.log(`Crawling: ${currentUrl}`);

        try {
            lastRequestTime = Date.now();

            totalRequests++;

            console.log(`Request: ${totalRequests}/${maxRequests}`);

            const response = await fetchPage(currentUrl, {userAgent});

            console.log(`HTTP Status: ${response.status}`);

            const contentType = response.headers["content-type"] || "";

            if (response.status < 200 || response.status >= 300 || !contentType.includes("text/html")) {
                console.log("Skipping: response is not successful HTML.");
                continue;
            }

            // Extract and validate the canonical URL.
            const canonicalUrl = extractCanonicalUrl(
                response.data,
                response.finalUrl || currentUrl,
                normalizedStartUrl
            );

            if (canonicalUrl) {
                console.log("Canonical URL:", canonicalUrl);
            } else {
                console.log("No valid canonical URL found.");
            }

            // Step 6: Check whether the HTML content is duplicated.
            const duplicateResult = checkAndRegisterContent(response.data, currentUrl, seenContent);

            if (duplicateResult.isDuplicate) {
                console.log("Skipped: duplicate page content detected.");
                console.log("Original URL:", duplicateResult.originalUrl);

                const links = extractLinks(response.data);

                for (const link of links) {
                    enqueueUrl(link, response.finalUrl || currentUrl);
                }

                continue;
            }

            console.log("Unique page content detected.");

            // Step 7: Save unique HTML content.
            const pageNumber = crawledPages.length + 1;
            const filename = `page-${pageNumber}.html`;
            const filePath = path.join(outputDir, filename);

            fs.writeFileSync(filePath, response.data, "utf8");

            crawledPages.push({
                url: currentUrl,
                finalUrl: response.finalUrl,
                canonicalUrl: canonicalUrl,
                contentHash: duplicateResult.hash,
                status: response.status,
                file: filename,
            });

            console.log(`Saved: ${filePath}`);

            // Step 8: Extract links from the downloaded page.
            const links = extractLinks(response.data);

            console.log(`Links found: ${links.length}`);

            // Step 9: Add new normalized internal URLs to the BFS queue.
            for (const link of links) {
                enqueueUrl(link, response.finalUrl || currentUrl);
            }

            console.log(`URLs waiting in queue: ${queue.length}`);
        } catch (error) {
            console.error(`Failed to crawl ${currentUrl}: ${error.message}`);
        }
    }

    let stopReason;

    if (totalRequests >= maxRequests) {
        stopReason = "MAX_REQUESTS_REACHED";
    } else if (crawledPages.length >= maxPages) {
        stopReason = "MAX_PAGES_REACHED";
    } else {
        stopReason = "QUEUE_EMPTY";
    }

    console.log("\nCrawling completed.");

    console.log(`Unique pages successfully crawled: ${crawledPages.length}`);

    console.log(`Total page fetch attempts: ${totalRequests}`);

    console.log(`Crawler trap rejections: ${skippedTraps}`);

    console.log(`Queue limit rejections: ${skippedQueueLimit}`);

    console.log(`URLs remaining in queue: ${queue.length}`);

    console.log(`Stop reason: ${stopReason}`);

    return crawledPages;
}

module.exports = {
    crawlWebsite,
};
