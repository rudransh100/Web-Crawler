
const {
    resolveUrl,
    isSameHost,
    getValidInternalUrl
} = require("../src/urlManager");

const startUrl = "https://books.toscrape.com/";

console.log("TEST 1: Resolve relative URL");

console.log(
    resolveUrl(
        "/catalogue/page-2.html",
        startUrl
    )
);

console.log("\nTEST 2: Same-host check");

console.log(
    isSameHost(
        "https://books.toscrape.com/page.html",
        startUrl
    )
);

console.log("\nTEST 3: External-host check");

console.log(
    isSameHost(
        "https://example.com/page.html",
        startUrl
    )
);

console.log("\nTEST 4: Internal URL validation");

console.log(
    getValidInternalUrl(
        "/catalogue/page-2.html",
        startUrl,
        startUrl
    )
);

console.log("\nTEST 5: External URL rejection");

console.log(
    getValidInternalUrl(
        "https://example.com/page.html",
        startUrl,
        startUrl
    )
);

console.log("\nTEST 6: Non-HTTP URL rejection");

console.log(
    resolveUrl(
        "mailto:test@example.com",
        startUrl
    )
);
