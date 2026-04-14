const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const bodyParser = require('body-parser');
const cors = require('cors');
const nodemailer = require('nodemailer');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));
app.use(express.static('public'));

// Database setup
const DB_PATH = path.join(__dirname, 'crm_data.db');
const db = new sqlite3.Database(DB_PATH, (err) => {
    if (err) {
        console.error('Database error:', err);
    } else {
        console.log('Connected to SQLite database');
        initializeDatabase();
    }
});

// Initialize database tables
function initializeDatabase() {
    db.serialize(() => {
        // Users table
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            role TEXT DEFAULT 'user',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        // Leads table
        db.run(`CREATE TABLE IF NOT EXISTS leads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            phone TEXT,
            email TEXT,
            source TEXT,
            status TEXT DEFAULT 'new',
            loan_amount REAL,
            property_address TEXT,
            property_city TEXT,
            property_state TEXT,
            notes TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        // Deals table
        db.run(`CREATE TABLE IF NOT EXISTS deals (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            lead_id INTEGER NOT NULL,
            deal_name TEXT NOT NULL,
            loan_amount REAL NOT NULL,
            status TEXT DEFAULT 'pre-approval',
            borrower_name TEXT,
            co_borrower_name TEXT,
            property_address TEXT,
            loan_type TEXT,
            interest_rate REAL,
            pre_approval_date DATETIME,
            days_in_stage INTEGER DEFAULT 0,
            notes TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(lead_id) REFERENCES leads(id)
        )`);

        // Deal needs list
        db.run(`CREATE TABLE IF NOT EXISTS deal_needs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            deal_id INTEGER NOT NULL,
            item TEXT NOT NULL,
            completed BOOLEAN DEFAULT 0,
            due_date DATETIME,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(deal_id) REFERENCES deals(id)
        )`);

        // Deal status history (for tracking days in stage)
        db.run(`CREATE TABLE IF NOT EXISTS deal_status_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            deal_id INTEGER NOT NULL,
            previous_status TEXT,
            new_status TEXT,
            changed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(deal_id) REFERENCES deals(id)
        )`);

        // Tasks table
        db.run(`CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT,
            assigned_to TEXT,
            deal_id INTEGER,
            completed BOOLEAN DEFAULT 0,
            due_date DATETIME,
            priority TEXT DEFAULT 'medium',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(deal_id) REFERENCES deals(id)
        )`);

        // Referral sources
        db.run(`CREATE TABLE IF NOT EXISTS referral_sources (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE NOT NULL,
            description TEXT,
            total_leads INTEGER DEFAULT 0,
            closed_deals INTEGER DEFAULT 0,
            revenue REAL DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        // Initialize default users if they don't exist
        db.run(`INSERT OR IGNORE INTO users (username, password, name, email, role) 
                VALUES (?, ?, ?, ?, ?)`,
            ['aryeh', 'password123', 'Aryeh Brecher', 'aryehbrecherclawd@outlook.com', 'admin'],
            (err) => {
                if (err) console.error('Error inserting default user:', err);
            }
        );

        // Initialize sample referral sources
        const sources = [
            { name: 'Direct Referral', description: 'Referral from existing clients' },
            { name: 'Realtor', description: 'Referrals from real estate agents' },
            { name: 'Website', description: 'Leads from website inquiry' },
            { name: 'Zillow', description: 'Zillow leads' },
            { name: 'Facebook', description: 'Facebook advertising' },
            { name: 'Google Ads', description: 'Google advertising' },
            { name: 'Other', description: 'Other sources' }
        ];

        sources.forEach(source => {
            db.run(`INSERT OR IGNORE INTO referral_sources (name, description) VALUES (?, ?)`,
                [source.name, source.description]
            );
        });

        console.log('Database initialized successfully');
    });
}

// ==================== AUTHENTICATION ====================

// Login endpoint
app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body;

    db.get(
        `SELECT id, username, name, email, role FROM users WHERE username = ? AND password = ?`,
        [username, password],
        (err, row) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            if (!row) {
                return res.status(401).json({ error: 'Invalid credentials' });
            }
            res.json({
                success: true,
                user: row,
                token: Buffer.from(username + ':' + password).toString('base64')
            });
        }
    );
});

// ==================== LEADS MANAGEMENT ====================

// Get all leads
app.get('/api/leads', (req, res) => {
    const { search, source, status } = req.query;

    let query = 'SELECT * FROM leads WHERE 1=1';
    const params = [];

    if (search) {
        query += ' AND (name LIKE ? OR email LIKE ? OR phone LIKE ?)';
        params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (source) {
        query += ' AND source = ?';
        params.push(source);
    }
    if (status) {
        query += ' AND status = ?';
        params.push(status);
    }

    query += ' ORDER BY created_at DESC';

    db.all(query, params, (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows || []);
    });
});

// Get single lead with deals
app.get('/api/leads/:id', (req, res) => {
    const leadId = req.params.id;

    db.get('SELECT * FROM leads WHERE id = ?', [leadId], (err, lead) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        if (!lead) {
            return res.status(404).json({ error: 'Lead not found' });
        }

        db.all('SELECT * FROM deals WHERE lead_id = ?', [leadId], (err, deals) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ ...lead, deals: deals || [] });
        });
    });
});

// Add new lead
app.post('/api/leads', (req, res) => {
    const {
        name, phone, email, source, loan_amount,
        property_address, property_city, property_state, notes
    } = req.body;

    db.run(
        `INSERT INTO leads (name, phone, email, source, loan_amount, property_address, property_city, property_state, notes, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [name, phone, email, source, loan_amount, property_address, property_city, property_state, notes, 'new'],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            // Update referral source stats
            if (source) {
                db.run('UPDATE referral_sources SET total_leads = total_leads + 1 WHERE name = ?', [source]);
            }

            res.json({ success: true, id: this.lastID });
        }
    );
});

// Update lead
app.put('/api/leads/:id', (req, res) => {
    const leadId = req.params.id;
    const { name, phone, email, source, status, loan_amount, property_address, property_city, property_state, notes } = req.body;

    db.run(
        `UPDATE leads SET name = ?, phone = ?, email = ?, source = ?, status = ?, loan_amount = ?,
         property_address = ?, property_city = ?, property_state = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [name, phone, email, source, status, loan_amount, property_address, property_city, property_state, notes, leadId],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ success: true });
        }
    );
});

// ==================== DEALS MANAGEMENT ====================

// Get all deals
app.get('/api/deals', (req, res) => {
    const query = `
        SELECT d.*, l.name as lead_name, l.source
        FROM deals d
        JOIN leads l ON d.lead_id = l.id
        ORDER BY d.updated_at DESC
    `;

    db.all(query, (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows || []);
    });
});

// Get deal with needs
app.get('/api/deals/:id', (req, res) => {
    const dealId = req.params.id;

    db.get('SELECT * FROM deals WHERE id = ?', [dealId], (err, deal) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        if (!deal) {
            return res.status(404).json({ error: 'Deal not found' });
        }

        db.all('SELECT * FROM deal_needs WHERE deal_id = ? ORDER BY completed, due_date', [dealId], (err, needs) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ ...deal, needs: needs || [] });
        });
    });
});

// Add new deal
app.post('/api/deals', (req, res) => {
    const {
        lead_id, deal_name, loan_amount, borrower_name, co_borrower_name,
        property_address, loan_type, interest_rate, notes
    } = req.body;

    db.run(
        `INSERT INTO deals (lead_id, deal_name, loan_amount, borrower_name, co_borrower_name,
         property_address, loan_type, interest_rate, status, pre_approval_date, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)`,
        [lead_id, deal_name, loan_amount, borrower_name, co_borrower_name, property_address, loan_type, interest_rate, 'pre-approval', notes],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ success: true, id: this.lastID });
        }
    );
});

// Update deal status
app.put('/api/deals/:id/status', (req, res) => {
    const dealId = req.params.id;
    const { status } = req.body;

    db.get('SELECT status FROM deals WHERE id = ?', [dealId], (err, deal) => {
        if (err || !deal) {
            return res.status(500).json({ error: err?.message || 'Deal not found' });
        }

        // Record status change
        db.run(
            'INSERT INTO deal_status_history (deal_id, previous_status, new_status) VALUES (?, ?, ?)',
            [dealId, deal.status, status]
        );

        // Update deal
        db.run(
            'UPDATE deals SET status = ?, days_in_stage = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [status, dealId],
            function(err) {
                if (err) {
                    return res.status(500).json({ error: err.message });
                }
                res.json({ success: true });
            }
        );
    });
});

// Add deal need
app.post('/api/deals/:id/needs', (req, res) => {
    const dealId = req.params.id;
    const { item, due_date } = req.body;

    db.run(
        'INSERT INTO deal_needs (deal_id, item, due_date) VALUES (?, ?, ?)',
        [dealId, item, due_date],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ success: true, id: this.lastID });
        }
    );
});

// Update deal need completion
app.put('/api/deal-needs/:id', (req, res) => {
    const needId = req.params.id;
    const { completed } = req.body;

    db.run(
        'UPDATE deal_needs SET completed = ? WHERE id = ?',
        [completed ? 1 : 0, needId],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ success: true });
        }
    );
});

// ==================== TASKS MANAGEMENT ====================

// Get all tasks (optionally filtered)
app.get('/api/tasks', (req, res) => {
    const { completed, deal_id, priority } = req.query;

    let query = `
        SELECT t.*, d.deal_name
        FROM tasks t
        LEFT JOIN deals d ON t.deal_id = d.id
        WHERE 1=1
    `;
    const params = [];

    if (completed !== undefined && completed !== '') {
        query += ' AND t.completed = ?';
        params.push(completed === 'true' || completed === '1' ? 1 : 0);
    }
    if (deal_id) {
        query += ' AND t.deal_id = ?';
        params.push(deal_id);
    }
    if (priority) {
        query += ' AND t.priority = ?';
        params.push(priority);
    }

    query += ` ORDER BY
        t.completed ASC,
        CASE t.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END,
        CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END,
        t.due_date ASC,
        t.created_at DESC`;

    db.all(query, params, (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows || []);
    });
});

// Add a new task
app.post('/api/tasks', (req, res) => {
    const {
        title, description, assigned_to,
        deal_id, due_date, priority
    } = req.body;

    if (!title || !title.trim()) {
        return res.status(400).json({ error: 'Title is required' });
    }

    db.run(
        `INSERT INTO tasks (title, description, assigned_to, deal_id, due_date, priority)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
            title.trim(),
            description || null,
            assigned_to || null,
            deal_id || null,
            due_date || null,
            priority || 'medium'
        ],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ success: true, id: this.lastID });
        }
    );
});

// Update a task (any fields)
app.put('/api/tasks/:id', (req, res) => {
    const taskId = req.params.id;
    const allowed = ['title', 'description', 'assigned_to', 'deal_id', 'due_date', 'priority', 'completed'];
    const updates = [];
    const params = [];

    allowed.forEach(field => {
        if (req.body[field] !== undefined) {
            if (field === 'completed') {
                updates.push('completed = ?');
                params.push(req.body.completed ? 1 : 0);
            } else {
                updates.push(`${field} = ?`);
                params.push(req.body[field]);
            }
        }
    });

    if (updates.length === 0) {
        return res.status(400).json({ error: 'No fields to update' });
    }

    params.push(taskId);

    db.run(
        `UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`,
        params,
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            if (this.changes === 0) {
                return res.status(404).json({ error: 'Task not found' });
            }
            res.json({ success: true });
        }
    );
});

// Delete a task
app.delete('/api/tasks/:id', (req, res) => {
    const taskId = req.params.id;

    db.run('DELETE FROM tasks WHERE id = ?', [taskId], function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        if (this.changes === 0) {
            return res.status(404).json({ error: 'Task not found' });
        }
        res.json({ success: true });
    });
});

// ==================== ANALYTICS ====================

// Get referral source analytics
app.get('/api/analytics/referral-sources', (req, res) => {
    const query = `
        SELECT 
            rs.id, rs.name, rs.total_leads,
            COUNT(CASE WHEN d.status = 'closing' THEN 1 END) as closed_deals,
            COALESCE(rs.revenue, 0) as revenue,
            ROUND(
                CASE 
                    WHEN rs.total_leads = 0 THEN 0
                    ELSE COUNT(CASE WHEN d.status = 'closing' THEN 1 END) * 100.0 / rs.total_leads
                END, 1
            ) as close_rate
        FROM referral_sources rs
        LEFT JOIN leads l ON rs.name = l.source
        LEFT JOIN deals d ON l.id = d.lead_id
        GROUP BY rs.id, rs.name, rs.total_leads
        ORDER BY rs.total_leads DESC
    `;

    db.all(query, (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows || []);
    });
});

// Get 30-day pre-approval reminders
app.get('/api/analytics/pre-approval-reminders', (req, res) => {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const query = `
        SELECT d.*, l.name as lead_name
        FROM deals d
        JOIN leads l ON d.lead_id = l.id
        WHERE d.status = 'pre-approval'
        AND d.pre_approval_date <= ?
        ORDER BY d.pre_approval_date ASC
    `;

    db.all(query, [thirtyDaysAgo.toISOString()], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows || []);
    });
});

// Get pipeline health
app.get('/api/analytics/pipeline-health', (req, res) => {
    const query = `
        SELECT 
            status,
            COUNT(*) as count,
            ROUND(AVG(days_in_stage), 1) as avg_days_in_stage
        FROM deals
        GROUP BY status
        ORDER BY
            CASE status
                WHEN 'pre-approval' THEN 1
                WHEN 'disclosure' THEN 2
                WHEN 'appraisal' THEN 3
                WHEN 'processing' THEN 4
                WHEN 'closing' THEN 5
                ELSE 6
            END
    `;

    db.all(query, (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows || []);
    });
});

// Get dashboard stats
app.get('/api/stats', (req, res) => {
    db.all(`
        SELECT 
            (SELECT COUNT(*) FROM leads WHERE DATE(created_at) >= DATE('now', '-7 days')) as leads_this_week,
            (SELECT COUNT(*) FROM leads WHERE DATE(created_at) >= DATE('now', '-30 days')) as leads_this_month,
            (SELECT COUNT(*) FROM deals WHERE status = 'closing' AND DATE(created_at) >= DATE('now', '-30 days')) as closed_this_month,
            (SELECT COALESCE(SUM(loan_amount), 0) FROM deals WHERE status IN ('pre-approval', 'disclosure', 'appraisal', 'processing', 'closing')) as revenue_pipeline,
            (SELECT COALESCE(AVG(loan_amount), 0) FROM deals) as avg_loan_amount,
            (SELECT COUNT(*) FROM deals WHERE status != 'closing') as active_deals
    `, (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        if (rows && rows[0]) {
            res.json(rows[0]);
        } else {
            res.json({
                leads_this_week: 0,
                leads_this_month: 0,
                closed_this_month: 0,
                revenue_pipeline: 0,
                avg_loan_amount: 0,
                active_deals: 0
            });
        }
    });
});

// ==================== START SERVER ====================

app.listen(PORT, '127.0.0.1', () => {
    console.log(`\n╔═══════════════════════════════════════╗`);
    console.log(`║   CRM DASHBOARD - MORTGAGE BUSINESS    ║`);
    console.log(`║   http://localhost:${PORT}                  ║`);
    console.log(`╚═══════════════════════════════════════╝\n`);
    console.log('✓ Server running');
    console.log('✓ Database: ' + DB_PATH);
    console.log('✓ Default user: aryeh / password123');
    console.log('✓ Ready to serve...\n');
});

module.exports = app;
