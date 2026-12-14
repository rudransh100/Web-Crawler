const fs = require('fs');
function openDatabase(file) {
    
    let Database;
    try { Database = require('node:sqlite').DatabaseSync; }
    catch { Database = require('better-sqlite3'); }
    const db = new Database(file);
    db.exec(`CREATE TABLE IF NOT EXISTS urls (url TEXT PRIMARY KEY, state TEXT NOT NULL, record TEXT);
        CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
        CREATE TABLE IF NOT EXISTS traffic (method TEXT, proxy TEXT, bytes INTEGER);`);
    return db;
}
module.exports = { openDatabase };
