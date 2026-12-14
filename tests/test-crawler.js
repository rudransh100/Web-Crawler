const path = require("path");

const { crawlWebsite } = require("../src/crawler");

async function main() {
    try {
        const results = await crawlWebsite({
            startUrl: "https://books.toscrape.com/",
            maxPages: 5,
            delay: 1000,
            outputDir: path.join(__dirname, "../output/pages")
        });

        console.log("\n===== CRAWL SUMMARY =====");
        console.log("Total pages:", results.length);

        results.forEach((page, index) => {
            console.log(`\nPage ${index + 1}`);
            console.log("URL:", page.url);
            console.log("Status:", page.status);
            console.log("Saved file:", page.file);
        });

    } catch (error) {
        console.error("Crawler test failed:", error.message);
    }
}

main();