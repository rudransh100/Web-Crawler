
const { fetchPage } = require("../src/fetcher");
const { extractLinks } = require("../src/parser");

async function main() {
    try {
        // Download the webpage
        const response = await fetchPage(
            "https://books.toscrape.com/"
        );

        // Extract links from downloaded HTML
        const links = extractLinks(response.data);

        console.log("Total links found:", links.length);

        console.log("\nFirst 15 links:");

        links.slice(0, 15).forEach((link, index) => {
            console.log(`${index + 1}. ${link}`);
        });

    } catch (error) {
        console.error("Error:", error.message);
    }
}

main();
