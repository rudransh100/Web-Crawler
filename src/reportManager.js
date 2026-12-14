const fs = require("fs");
const path = require("path");
function writeReport(db, out, config, elapsed, reason) {
    const rows = db
    .prepare("SELECT record FROM urls WHERE record IS NOT NULL ORDER BY rowid")
    .all()
    .map((r) => JSON.parse(r.record));
    const traffic = db
    .prepare("SELECT method, proxy, COUNT(*) AS requests, SUM(bytes) AS bytes FROM traffic GROUP BY method, proxy")
    .all();
    const report = {
        urls_found: db.prepare("SELECT COUNT(*) AS n FROM urls").get().n,
        pages_saved: 0,
        duplicates: 0,
        blocked: 0,
        disallowed: 0,
        trap_skipped: 0,
        failed: 0,
        total_requests: 0,
        total_bytes: 0,
        time_taken_seconds: elapsed,
        requests_by_fetch_method: {},
        bytes_by_fetch_method: {},
        requests_by_proxy_type: {},
        bytes_by_proxy_type: {},
        estimated_proxy_cost: 0,
        stop_reason: reason,
    };
    const keys = {
        SAVED: "pages_saved",
        DUPLICATE: "duplicates",
        BLOCKED: "blocked",
        DISALLOWED: "disallowed",
        TRAP_SKIPPED: "trap_skipped",
        FAILED: "failed",
    };
    for (const row of rows) report[keys[row.outcome]]++;
    for (const t of traffic) {
        report.total_requests += t.requests;
        report.total_bytes += t.bytes;
        for (const [key, group, value] of [
            ["requests_by_fetch_method", t.method, t.requests],
            ["bytes_by_fetch_method", t.method, t.bytes],
            ["requests_by_proxy_type", t.proxy, t.requests],
            ["bytes_by_proxy_type", t.proxy, t.bytes],
        ])
            report[key][group] = (report[key][group] || 0) + value;
        report.estimated_proxy_cost += (t.bytes / 1e9) * (config.proxies.types[t.proxy]?.pricePerGB || 0);
    }
    fs.writeFileSync(path.join(out, "manifest.jsonl"), rows.map((r) => JSON.stringify(r) + "\n").join(""));
    fs.writeFileSync(path.join(out, "report.json"), JSON.stringify(report, null, 2));
    return report;
}
module.exports = {writeReport};
