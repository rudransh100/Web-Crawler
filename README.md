# Responsible Website Crawler

A Node.js website crawler that discovers pages from a starting URL, downloads HTML, records each URL outcome, and produces a crawl manifest and summary report.

The crawler is designed for the supplied practice sites, especially `web-scraping.dev`. It uses ordinary code and libraries during crawling; it does not use an LLM or AI agent to fetch pages, inspect page content, or make crawl decisions.

## 1. Requirements

- Node.js 20 or later
- npm
- Internet access to the target practice website

Install the project dependencies:

```powershell
npm install
```

If the configured headless-browser fetch method is used, install Playwright's browser:
```powershell
npx playwright install chromium
```

## 2. Run the crawler

The required starting URL is passed with `--start-url`.

Run a crawl with the default settings:

```powershell
node crawl.js --start-url https://web-scraping.dev --out ./output
```

Example with explicit limits:

```powershell
node crawl.js --start-url https://web-scraping.dev --out ./output --max-pages 10000 --concurrency 2 --delay 2000
```

Resume a previous crawl using the same output directory:

```powershell
node crawl.js --start-url https://web-scraping.dev --out ./output --max-pages 10000 --concurrency 2 --delay 2000 --resume
```

Target product URLs:

```powershell
node crawl.js --start-url https://web-scraping.dev --out ./output --only products
```

Supported command-line options:

| Option | Description | Default |
|---|---|---:|
| `--start-url <url>` | Required starting URL | — |
| `--out <directory>` | Output directory | `./output` |
| `--resume` | Resume the crawl stored in the output database | `false` |
| `--max-pages <number>` | Maximum pages to save | `100` |
| `--concurrency <number>` | Configured concurrency | `2` |
| `--delay <number>` | Request delay in milliseconds | `2000` |
| `--only <type>` | Targeted mode; currently `products` | All pages |

The crawler accepts HTTP and HTTPS starting URLs. Use the practice sites specified by the assignment; do not test against real websites' access protections.

## 3. Configuration

Crawler settings are stored in `config/config.json`. The current configuration format is:

```json
{
  "http": {
    "timeout": 15000,
    "maxRedirects": 5,
    "userAgent": "StudentResearchCrawler/1.0 (Educational Project)",
    "headers": {
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
    }
  },
  "crawler": {
    "maxPages": 100,
    "concurrency": 2,
    "requestDelay": 2000,
    "maxRetries": 3,
    "retryBackoff": 1000,
    "maxUrlLength": 2048,
    "maxQueryParameters": 15,
    "maxRedirects": 5
  },
  "fetchMethods": {
    "preferred": "HTTP",
    "browserLikeHttp": true,
    "headlessBrowser": true,
    "allowEscalation": true
  },
  "browser": {
    "headless": true,
    "timeout": 30000
  },
  "proxies": {
    "enabled": false,
    "escalationEnabled": false,
    "types": {
      "NONE": {
        "url": "",
        "pricePerGB": 0
      },
      "DATACENTER": {
        "url": "",
        "pricePerGB": 1.5
      },
      "RESIDENTIAL": {
        "url": "",
        "pricePerGB": 5
      },
      "MOBILE": {
        "url": "",
        "pricePerGB": 10
      }
    }
  },
  "output": {
    "directory": "./output"
  },
  "traps": {
    "enabled": true,
    "blockedQueryParameters": ["sessionid", "session_id", "sid"],
    "maxRepeatedPathSegments": 5
  },
  "targetedMode": {
    "products": {
      "enabled": true,
      "urlPatterns": ["/product/", "/products/", "/item/"]
    }
  }
}
```

### Proxy configuration

Proxy settings are supplied through `config/config.json`; proxy services do not need to be purchased for the assignment.

- Set `proxies.enabled` to `true` to select a configured proxy.
- Set `proxies.escalationEnabled` according to the desired configuration.
- Set the relevant proxy type's `url` to the proxy URL supplied by the operator.
- Set `pricePerGB` to the provider's price per gigabyte.

The checked-in configuration keeps proxies disabled and uses `NONE` for the recorded practice crawl. Do not commit real proxy credentials or secrets to a public repository. Use local, uncommitted configuration for credentials.

## 4. Output

The crawler writes its output to the directory passed with `--out` (default `./output`).

```text
output/
├── pages/
│   ├── page-1.html
│   ├── page-2.html
│   └── ...
├── state.db
├── manifest.jsonl
└── report.json
```

- `pages/`: raw HTML files for pages saved by the crawler.
- `manifest.jsonl`: one JSON object per URL record. The records include the discovered URL, final URL, canonical URL, HTTP status, outcome, fetch method, proxy type, attempts, bytes, content hash, and fetch time.
- `report.json`: totals for discovered URLs, saved pages, duplicates, blocked/disallowed/trap/failed outcomes, requests, bytes, elapsed time, traffic by fetch method and proxy type, estimated proxy cost, and stop reason.
- `state.db`: SQLite state used to persist crawl progress and support resume.

The assignment asks for `pages/`, `manifest.jsonl`, and `report.json`. The database is retained by this implementation to support resuming a crawl. If the HTML directory is large, the assignment permits leaving `pages/` out of the submitted sample run.

## 5. Tests

Test files are kept in `tests/`. Run the tests from the project root. Examples:

```powershell
node tests/test-url-normalization.js
node tests/test-sitemap-discovery.js
node tests/test-duplicateManager.js
node tests/test-canonicalManager.js
node tests/test-trapManager.js
node tests/test-errorClassifier.js
node tests/test-retryManager.js
node tests/test-backoff-integration.js
node tests/test-retryAfter.js
node tests/test-rateLimiter.js
node tests/test-fetcher-timeout.js
node tests/test-phase4-integration.js
```

A test that starts a local HTTP server may use a dynamically assigned local port. Run the test files individually if a combined run causes port or timing conflicts.

## 6. Sample run: web-scraping.dev

The completed sample crawl in the submitted output directory reported:

| Metric | Result |
|---|---:|
| URLs found | 5,172 |
| Pages saved | 5,162 |
| Duplicates | 0 |
| Blocked | 0 |
| Disallowed | 0 |
| Trap skipped | 0 |
| Failed | 10 |
| Total requests | 5,226 |
| Total bytes | 5,592,552 |
| Time taken | 11,837.004 seconds |
| Fetch method | HTTP |
| Proxy type | NONE |
| Estimated proxy cost | 0 |
| Stop reason | `QUEUE_EMPTY` |

`QUEUE_EMPTY` means the crawl stopped after its discovered URL queue was exhausted. Ten URL attempts were recorded as failed; therefore, the report does not claim that every request succeeded.

### Important: Resume and Output Directory

Each crawl should use its own output directory.

- To start a new crawl, use a new or empty output directory.
- To resume an existing crawl, use `--resume` with the same starting URL, output directory, and target mode.
- The crawler prevents accidentally overwriting existing crawl data.

Example:

```powershell
# Start a new crawl
node crawl.js --start-url https://books.toscrape.com --out ./books-output

# Resume the same crawl
node crawl.js --start-url https://books.toscrape.com --out ./books-output --resume

# Crawl a different website
node crawl.js --start-url https://web-scraping.dev --out ./web-output
```

## 7. Targeted mode: products

Use:

```powershell
node crawl.js --start-url https://web-scraping.dev --out ./output-products --only products
```

The configured product URL patterns are `/product/`, `/products/`, and `/item/` in `config/config.json`.

The current implementation uses these URL patterns to identify product URLs. It does not establish that product discovery is request-optimal: it still needs to discover candidate URLs, and the targeted mode should be evaluated using its own `manifest.jsonl` and `report.json`. Compare its request count and downloaded bytes with a full crawl before making claims about savings.

## 8. Design note

### 1. How do websites tell bots from people? Which checks does this crawler handle?

Websites can use request rate and timing, IP reputation, HTTP headers, TLS and HTTP fingerprints, cookies and sessions, browser JavaScript behaviour, and known challenge or block responses. A block page can sometimes be returned with HTTP status `200`, so status codes alone are not enough.

This crawler uses a declared User-Agent and Accept headers, request delays and per-host rate limiting, robots.txt rules, handling for HTTP `429` and `Retry-After`, timeouts, and retry limits. It also includes block-response detection and configurable HTTP, browser-like HTTP, and headless-browser fetch options. These checks are not equivalent to reproducing a real user's browser fingerprint, and the implementation should not be represented as bypassing commercial bot protection.

### 2. What options exist to avoid getting blocked, and why did you pick yours?

Responsible options include respecting robots.txt and crawl delays, reducing request frequency, limiting concurrent requests, using conditional requests where supported, stopping or backing off on `429` and block responses, and using a proxy only when permitted and necessary.

The crawler starts with ordinary HTTP and the proxy configuration is disabled by default. This keeps the sample run inexpensive and avoids sending traffic through a paid proxy unnecessarily. The configuration contains proxy types and per-GB prices so an operator can supply permitted proxy settings if the assignment environment requires them. The crawler should stop or defer when access is denied rather than trying to defeat a site's protections.

### 3. What would crawling a 100,000-page site cost with this design?

The cost depends on average response size, retries, fetch method, and proxy type. For a transparent estimate, assume:

- 100,000 successful pages;
- average downloaded response size of 100 KB per page;
- no retries or extra requests;
- decimal gigabytes (1 GB = 1,000,000,000 bytes);
- all traffic uses one proxy type for the example.

Estimated traffic:

`100,000 × 100 KB = 10,000,000,000 bytes = 10 GB`

Using the example prices in `config/config.json`:

| Proxy type | Example price per GB | Estimated cost for 10 GB |
|---|---:|---:|
| NONE | $0 | $0 |
| DATACENTER | $1.50 | $15 |
| RESIDENTIAL | $5.00 | $50 |
| MOBILE | $10.00 | $100 |

These are illustrative estimates based on the example configuration, not provider quotes. Actual cost may be higher if retries, redirects, browser resources, or larger pages increase transferred bytes. With no proxy, the direct proxy cost is zero, although hosting and bandwidth may still have costs.

### 4. What would you change for a site protected by a service like Cloudflare or DataDome?

I would first check the site's terms and obtain permission to crawl it. I would respect robots.txt and published limits, identify whether an official API or data export is available, and contact the site owner if automated access is blocked. I would not attempt to defeat CAPTCHA, access controls, or other protective challenges. If access is not authorised, the crawler should stop and record the block outcome rather than escalate to evasion.

### 5. Which rules does your crawler follow to crawl responsibly, and why?

The crawler is designed to:

- read and obey robots.txt rules;
- respect the site's crawl delay and apply request spacing;
- keep crawling within the starting hostname;
- use request timeouts and bounded retries;
- honour rate-limit responses and `Retry-After`;
- limit URL growth using URL and crawler-trap checks;
- avoid saving duplicate page content;
- retain crawl state so saved pages are not needlessly downloaded again when resuming;
- record failures and stop reasons in its output.

These rules reduce unnecessary load, prevent uncontrolled crawling, make the run auditable, and avoid repeatedly requesting pages that the site has disallowed or temporarily refused.

## 9. AI assistance disclosure

AI coding assistance was used during development to help explain concepts, draft and review code, suggest tests, and prepare documentation. The crawler itself uses ordinary program code and libraries at runtime; it does not call an LLM or AI agent to fetch pages or make crawl decisions. The author is responsible for reviewing and understanding the submitted implementation.

## 10. Limitations

- The sample report describes one run on `web-scraping.dev`; results on other websites may differ.
- The sample run used HTTP with no proxy. It does not demonstrate paid-proxy escalation.
- Browser-like and headless-browser options are configurable, but their effectiveness and resource cost should be tested separately before relying on them.
- Targeted product mode relies on configured URL patterns and should be evaluated against the target site's actual URL structure.
- The crawler should not be used to bypass access controls, CAPTCHA, or a site's stated restrictions.
