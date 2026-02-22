const express = require('express');
const { Pool } = require('pg');
const path = require('path');
const fs = require('fs');
const bodyParser = require('body-parser');
const cors = require('cors');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));
app.use(express.static('public'));

// Serve manifest.json
app.get('/manifest.json', (req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json');
    res.sendFile(path.join(__dirname, 'manifest.json'));
});

// Serve task mobile app
app.get('/tasks', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'tasks.html'));
});

// PostgreSQL Database setup
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false
    }
});

pool.on('error', (err) => {
    console.error('Unexpected error on idle client', err);
});

// Initialize database tables
async function initializeDatabase() {
    try {
        // Users table
        await pool.query(`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                role TEXT DEFAULT 'user',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Leads table
        await pool.query(`
            CREATE TABLE IF NOT EXISTS leads (
                id SERIAL PRIMARY KEY,
                name TEXT NOT NULL,
                phone TEXT,
                email TEXT,
                loan_amount REAL,
                property_address TEXT,
                property_city TEXT,
                property_state TEXT,
                source TEXT,
                status TEXT DEFAULT 'new',
                notes TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Deals table
        await pool.query(`
            CREATE TABLE IF NOT EXISTS deals (
                id SERIAL PRIMARY KEY,
                lead_id INTEGER NOT NULL,
                deal_name TEXT NOT NULL,
                loan_amount REAL NOT NULL,
                status TEXT DEFAULT 'pre-approval',
                borrower_name TEXT,
                co_borrower_name TEXT,
                property_address TEXT,
                loan_type TEXT,
                interest_rate REAL,
                pre_approval_date TIMESTAMP,
                days_in_stage INTEGER DEFAULT 0,
                notes TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(lead_id) REFERENCES leads(id)
            )
        `);

        // Deal needs list
        await pool.query(`
            CREATE TABLE IF NOT EXISTS deal_needs (
                id SERIAL PRIMARY KEY,
                deal_id INTEGER NOT NULL,
                item TEXT NOT NULL,
                completed BOOLEAN DEFAULT false,
                due_date TIMESTAMP,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(deal_id) REFERENCES deals(id)
            )
        `);

        // Deal status history
        await pool.query(`
            CREATE TABLE IF NOT EXISTS deal_status_history (
                id SERIAL PRIMARY KEY,
                deal_id INTEGER NOT NULL,
                previous_status TEXT,
                new_status TEXT,
                changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(deal_id) REFERENCES deals(id)
            )
        `);

        // Tasks table
        await pool.query(`
            CREATE TABLE IF NOT EXISTS tasks (
                id SERIAL PRIMARY KEY,
                title TEXT NOT NULL,
                description TEXT,
                assigned_to TEXT,
                deal_id INTEGER,
                completed BOOLEAN DEFAULT false,
                due_date TIMESTAMP,
                priority TEXT DEFAULT 'medium',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(deal_id) REFERENCES deals(id)
            )
        `);

        // Referral sources
        await pool.query(`
            CREATE TABLE IF NOT EXISTS referral_sources (
                id SERIAL PRIMARY KEY,
                name TEXT UNIQUE NOT NULL,
                description TEXT,
                total_leads INTEGER DEFAULT 0,
                closed_deals INTEGER DEFAULT 0,
                revenue REAL DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Insert default user
        await pool.query(
            `INSERT INTO users (username, password, name, email, role) 
             VALUES ($1, $2, $3, $4, $5) 
             ON CONFLICT (username) DO NOTHING`,
            ['aryeh', 'password123', 'Aryeh Brecher', 'aryehbrecherclawd@outlook.com', 'admin']
        );

        // Initialize referral sources
        const sources = [
            { name: 'Direct Referral', description: 'Referral from existing clients' },
            { name: 'Realtor', description: 'Referrals from real estate agents' },
            { name: 'Website', description: 'Leads from website inquiry' },
            { name: 'Zillow', description: 'Zillow leads' },
            { name: 'Facebook', description: 'Facebook advertising' },
            { name: 'Google Ads', description: 'Google advertising' },
            { name: 'Other', description: 'Other sources' }
        ];

        for (const source of sources) {
            await pool.query(
                `INSERT INTO referral_sources (name, description) VALUES ($1, $2) 
                 ON CONFLICT (name) DO NOTHING`,
                [source.name, source.description]
            );
        }

        console.log('Database initialized successfully');
    } catch (error) {
        console.error('Database initialization error:', error);
    }
}

// Routes: Authentication
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;

    try {
        const result = await pool.query(
            'SELECT * FROM users WHERE username = $1 AND password = $2',
            [username, password]
        );

        if (result.rows.length > 0) {
            res.json({ success: true, user: result.rows[0] });
        } else {
            res.status(401).json({ success: false, error: 'Invalid credentials' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Routes: Leads
app.get('/api/leads', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM leads ORDER BY created_at DESC');
        res.json(result.rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/leads', async (req, res) => {
    const { name, phone, email, loan_amount, property_address, property_city, property_state, source, notes } = req.body;

    try {
        const result = await pool.query(
            `INSERT INTO leads (name, phone, email, loan_amount, property_address, property_city, property_state, source, notes)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING *`,
            [name, phone, email, loan_amount, property_address, property_city, property_state, source, notes]
        );
        res.json(result.rows[0]);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Routes: Deals
app.get('/api/deals', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT d.*, l.name as lead_name FROM deals d
             LEFT JOIN leads l ON d.lead_id = l.id
             ORDER BY d.created_at DESC`
        );
        res.json(result.rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/deals', async (req, res) => {
    const { lead_id, deal_name, loan_amount, borrower_name, co_borrower_name, property_address, loan_type, notes } = req.body;

    try {
        const result = await pool.query(
            `INSERT INTO deals (lead_id, deal_name, loan_amount, borrower_name, co_borrower_name, property_address, loan_type, notes)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING *`,
            [lead_id, deal_name, loan_amount, borrower_name, co_borrower_name, property_address, loan_type, notes]
        );
        res.json(result.rows[0]);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Routes: Deal Needs
app.get('/api/deals/:id/needs', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM deal_needs WHERE deal_id = $1 ORDER BY created_at DESC',
            [req.params.id]
        );
        res.json(result.rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/deals/:id/needs', async (req, res) => {
    const { item, due_date } = req.body;

    try {
        const result = await pool.query(
            `INSERT INTO deal_needs (deal_id, item, due_date)
             VALUES ($1, $2, $3)
             RETURNING *`,
            [req.params.id, item, due_date]
        );
        res.json(result.rows[0]);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Routes: Tasks
app.get('/api/tasks', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM tasks ORDER BY CASE WHEN completed THEN 1 ELSE 0 END, due_date ASC'
        );
        res.json(result.rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/tasks', async (req, res) => {
    const { title, description, assigned_to, deal_id, due_date, priority } = req.body;

    try {
        const result = await pool.query(
            `INSERT INTO tasks (title, description, assigned_to, deal_id, due_date, priority)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [title, description, assigned_to, deal_id, due_date, priority || 'medium']
        );
        res.json(result.rows[0]);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.patch('/api/tasks/:id', async (req, res) => {
    const { completed, title, description, due_date, priority } = req.body;

    try {
        let query = 'UPDATE tasks SET updated_at = NOW()';
        let params = [];
        let paramIndex = 1;

        if (completed !== undefined) {
            query += `, completed = $${paramIndex++}`;
            params.push(completed);
        }
        if (title) {
            query += `, title = $${paramIndex++}`;
            params.push(title);
        }
        if (description) {
            query += `, description = $${paramIndex++}`;
            params.push(description);
        }
        if (due_date) {
            query += `, due_date = $${paramIndex++}`;
            params.push(due_date);
        }
        if (priority) {
            query += `, priority = $${paramIndex++}`;
            params.push(priority);
        }

        query += ` WHERE id = $${paramIndex} RETURNING *`;
        params.push(req.params.id);

        const result = await pool.query(query, params);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Task not found' });
        }
        res.json(result.rows[0]);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Routes: Dashboard stats
app.get('/api/stats', async (req, res) => {
    try {
        const leads = await pool.query('SELECT COUNT(*) as total FROM leads');
        const deals = await pool.query('SELECT COUNT(*) as total FROM deals WHERE status IN ($1, $2, $3)', 
            ['pre-approval', 'in-progress', 'closing']);
        const closed = await pool.query('SELECT COUNT(*) as total FROM deals WHERE status = $1', ['closed']);

        res.json({
            totalLeads: parseInt(leads.rows[0].total),
            activeDeal: parseInt(deals.rows[0].total),
            closedDeals: parseInt(closed.rows[0].total)
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', message: 'CRM Dashboard is running' });
});

// Start server
app.listen(PORT, () => {
    console.log(`CRM Dashboard running on port ${PORT}`);
    initializeDatabase();
});

module.exports = app;
