const sqlite3 = require('sqlite3').verbose();
const path = require('path');

class Database {
    constructor() {
        this.db = null;
    }

    // Initialize the database connection and create tables
    async init() {
        return new Promise((resolve, reject) => {
            const dbPath = path.join(__dirname, 'nodes.db');
            this.db = new sqlite3.Database(dbPath, (err) => {
                if (err) {
                    console.error('Error opening database:', err.message);
                    reject(err);
                } else {
                    console.log('Connected to SQLite database');
                    this.createTables().then(resolve).catch(reject);
                }
            });
        });
    }

    // Create the nodes table
    async createTables() {
        return new Promise((resolve, reject) => {
            const createNodesTable = `
                CREATE TABLE IF NOT EXISTS nodes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL UNIQUE,
                    url TEXT NOT NULL,
                    status TEXT DEFAULT 'active',
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `;

            this.db.run(createNodesTable, (err) => {
                if (err) {
                    console.error('Error creating nodes table:', err.message);
                    reject(err);
                } else {
                    console.log('Nodes table created or already exists');
                    resolve();
                }
            });
        });
    }

    // Register a new node
    async registerNode(name, url) {
        return new Promise((resolve, reject) => {
            const query = `
                INSERT INTO nodes (name, url) 
                VALUES (?, ?)
            `;
            
            this.db.run(query, [name, url], function(err) {
                if (err) {
                    if (err.message.includes('UNIQUE constraint failed')) {
                        reject(new Error('Node with this name already exists'));
                    } else {
                        reject(err);
                    }
                } else {
                    resolve({
                        id: this.lastID,
                        name,
                        url,
                        status: 'active',
                        created_at: new Date().toISOString()
                    });
                }
            });
        });
    }

    // Get all registered nodes
    async getAllNodes() {
        return new Promise((resolve, reject) => {
            const query = 'SELECT * FROM nodes ORDER BY created_at DESC';
            
            this.db.all(query, [], (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    // Get active nodes only
    async getActiveNodes() {
        return new Promise((resolve, reject) => {
            const query = 'SELECT * FROM nodes WHERE status = ? ORDER BY created_at DESC';
            
            this.db.all(query, ['active'], (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    // Update node status
    async updateNodeStatus(id, status) {
        return new Promise((resolve, reject) => {
            const query = `
                UPDATE nodes 
                SET status = ?, updated_at = CURRENT_TIMESTAMP 
                WHERE id = ?
            `;
            
            this.db.run(query, [status, id], function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve({ changes: this.changes });
                }
            });
        });
    }

    // Close database connection
    close() {
        if (this.db) {
            this.db.close((err) => {
                if (err) {
                    console.error('Error closing database:', err.message);
                } else {
                    console.log('Database connection closed');
                }
            });
        }
    }
}

module.exports = Database;
