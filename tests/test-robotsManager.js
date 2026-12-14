const {
    DEFAULT_USER_AGENT,
    parseRobotsTxt,
    isUrlAllowed
} = require("../src/robotsManager");

const robotsUrl = "https://example.com/robots.txt";

const robotsContent = `
User-agent: *
Disallow: /private/
Allow: /catalogue/
Crawl-delay: 2
Sitemap: https://example.com/sitemap.xml
`;

// Parse the sample robots.txt.
const rules = parseRobotsTxt(robotsUrl, robotsContent);

const robotsData = {
    canCrawl: true,
    rules
};

console.log("TEST 1: Allowed URL");

console.log(
    isUrlAllowed(
        robotsData,
        "https://example.com/catalogue/book.html"
    )
);

console.log("\nTEST 2: Disallowed URL");

console.log(
    isUrlAllowed(
        robotsData,
        "https://example.com/private/data.html"
    )
);

console.log("\nTEST 3: Crawl delay");

console.log(rules.getCrawlDelay(DEFAULT_USER_AGENT));

console.log("\nTEST 4: Sitemap");

console.log(rules.getSitemaps());

console.log("\nTEST 5: Fail-safe when rules are unavailable");

console.log(
    isUrlAllowed(
        { canCrawl: false, rules: null },
        "https://example.com/catalogue/book.html"
    )
);