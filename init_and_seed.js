const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = path.join(__dirname, 'crm_data.db');

function initializeDatabase() {
    const db = new sqlite3.Database(DB_PATH, (err) => {
        if (err) {
            console.error('Database error:', err);
            return;
        }
        
        console.log('Initializing database...\n');
        
        db.serialize(() => {
            // Create tables
            db.run(`CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                role TEXT DEFAULT 'user',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`);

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

            db.run(`CREATE TABLE IF NOT EXISTS deal_needs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                deal_id INTEGER NOT NULL,
                item TEXT NOT NULL,
                completed BOOLEAN DEFAULT 0,
                due_date DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(deal_id) REFERENCES deals(id)
            )`);

            db.run(`CREATE TABLE IF NOT EXISTS deal_status_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                deal_id INTEGER NOT NULL,
                previous_status TEXT,
                new_status TEXT,
                changed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(deal_id) REFERENCES deals(id)
            )`);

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

            db.run(`CREATE TABLE IF NOT EXISTS referral_sources (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT UNIQUE NOT NULL,
                description TEXT,
                total_leads INTEGER DEFAULT 0,
                closed_deals INTEGER DEFAULT 0,
                revenue REAL DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`);

            // Insert default user
            db.run(`INSERT OR IGNORE INTO users (username, password, name, email, role) 
                    VALUES (?, ?, ?, ?, ?)`,
                ['aryeh', 'password123', 'Aryeh Brecher', 'aryehbrecherclawd@outlook.com', 'admin'],
                (err) => {
                    if (err) console.error('Error inserting user:', err);
                }
            );

            // Insert referral sources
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
                    [source.name, source.description],
                    (err) => {
                        if (err) console.error('Error inserting source:', err);
                    }
                );
            });

            // Clear and seed with sample data
            setTimeout(() => {
                seedSampleData(db);
            }, 500);
        });
    });
}

function seedSampleData(db) {
    const sampleLeads = [
        {
            name: 'John Smith',
            phone: '555-0101',
            email: 'john.smith@email.com',
            source: 'Realtor',
            status: 'active',
            loan_amount: 450000,
            property_address: '123 Main Street',
            property_city: 'Springfield',
            property_state: 'IL'
        },
        {
            name: 'Sarah Johnson',
            phone: '555-0102',
            email: 'sarah.j@email.com',
            source: 'Website',
            status: 'active',
            loan_amount: 350000,
            property_address: '456 Oak Avenue',
            property_city: 'Chicago',
            property_state: 'IL'
        },
        {
            name: 'Mike Davis',
            phone: '555-0103',
            email: 'mdavis@email.com',
            source: 'Direct Referral',
            status: 'active',
            loan_amount: 550000,
            property_address: '789 Elm Street',
            property_city: 'Naperville',
            property_state: 'IL'
        },
        {
            name: 'Emily Chen',
            phone: '555-0104',
            email: 'echen@email.com',
            source: 'Zillow',
            status: 'new',
            loan_amount: 400000,
            property_address: '321 Pine Road',
            property_city: 'Evanston',
            property_state: 'IL'
        },
        {
            name: 'Robert Wilson',
            phone: '555-0105',
            email: 'rwilson@email.com',
            source: 'Facebook',
            status: 'new',
            loan_amount: 500000,
            property_address: '654 Maple Drive',
            property_city: 'Schaumburg',
            property_state: 'IL'
        },
        {
            name: 'Lisa Anderson',
            phone: '555-0106',
            email: 'landerson@email.com',
            source: 'Google Ads',
            status: 'active',
            loan_amount: 380000,
            property_address: '987 Cedar Lane',
            property_city: 'Arlington Heights',
            property_state: 'IL'
        }
    ];

    const sampleDeals = [
        {
            lead_id: 1,
            deal_name: 'Smith Residence - Conventional',
            loan_amount: 450000,
            borrower_name: 'John Smith',
            co_borrower_name: 'Jane Smith',
            property_address: '123 Main Street, Springfield, IL',
            loan_type: 'Conventional',
            status: 'disclosure',
            interest_rate: 6.5
        },
        {
            lead_id: 2,
            deal_name: 'Johnson Home Purchase - FHA',
            loan_amount: 350000,
            borrower_name: 'Sarah Johnson',
            co_borrower_name: null,
            property_address: '456 Oak Avenue, Chicago, IL',
            loan_type: 'FHA',
            status: 'pre-approval',
            interest_rate: 6.75
        },
        {
            lead_id: 3,
            deal_name: 'Davis Property - Conventional',
            loan_amount: 550000,
            borrower_name: 'Mike Davis',
            co_borrower_name: 'Mary Davis',
            property_address: '789 Elm Street, Naperville, IL',
            loan_type: 'Conventional',
            status: 'appraisal',
            interest_rate: 6.45
        },
        {
            lead_id: 1,
            deal_name: 'Smith Vacation Home - Conventional',
            loan_amount: 280000,
            borrower_name: 'John Smith',
            co_borrower_name: null,
            property_address: '555 Beach Road, Miami, FL',
            loan_type: 'Conventional',
            status: 'processing',
            interest_rate: 7.0
        },
        {
            lead_id: 3,
            deal_name: 'Davis Commercial - Investment',
            loan_amount: 750000,
            borrower_name: 'Mike Davis',
            co_borrower_name: null,
            property_address: '222 Commerce Street, Chicago, IL',
            loan_type: 'Conventional',
            status: 'pre-approval',
            interest_rate: 7.25
        }
    ];

    console.log('Loading sample data...\n');

    let leadCount = 0;
    sampleLeads.forEach((lead) => {
        db.run(
            `INSERT INTO leads (name, phone, email, source, status, loan_amount, property_address, property_city, property_state)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [lead.name, lead.phone, lead.email, lead.source, lead.status, lead.loan_amount, 
             lead.property_address, lead.property_city, lead.property_state],
            function(err) {
                if (err) {
                    console.error('Error inserting lead:', err);
                } else {
                    leadCount++;
                }
            }
        );
    });

    let dealCount = 0;
    let needCount = 0;
    
    setTimeout(() => {
        sampleDeals.forEach(deal => {
            db.run(
                `INSERT INTO deals (lead_id, deal_name, loan_amount, borrower_name, co_borrower_name, 
                 property_address, loan_type, status, interest_rate, pre_approval_date, days_in_stage)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '-5 days'), ?)`,
                [deal.lead_id, deal.deal_name, deal.loan_amount, deal.borrower_name, deal.co_borrower_name,
                 deal.property_address, deal.loan_type, deal.status, deal.interest_rate, 0],
                function(err) {
                    if (err) {
                        console.error('Error inserting deal:', err);
                    } else {
                        dealCount++;
                        
                        // Add sample needs
                        const dealNeeds = {
                            1: ['W-2 forms (2 years)', 'Pay stubs (recent 2 months)', 'Tax returns (2 years)', 'Bank statements (2 months)'],
                            2: ['Employment verification', 'Credit authorization form'],
                            3: ['Appraisal inspection scheduled', 'Title search completed'],
                            4: ['Final underwriting approval', 'Clear to close document'],
                            5: ['Partnership agreement', 'Business tax returns']
                        };

                        const needs = dealNeeds[deal.lead_id] || [];
                        needs.forEach((item, idx) => {
                            db.run(
                                `INSERT INTO deal_needs (deal_id, item, completed) VALUES (?, ?, ?)`,
                                [this.lastID, item, idx < 2 ? 1 : 0],
                                (err) => {
                                    if (!err) needCount++;
                                }
                            );
                        });
                    }
                }
            );
        });

        setTimeout(() => {
            db.run('UPDATE referral_sources SET total_leads = 2 WHERE name = "Realtor"');
            db.run('UPDATE referral_sources SET total_leads = 1 WHERE name = "Website"');
            db.run('UPDATE referral_sources SET total_leads = 2 WHERE name = "Direct Referral"');
            db.run('UPDATE referral_sources SET total_leads = 1 WHERE name = "Zillow"');
            db.run('UPDATE referral_sources SET total_leads = 1 WHERE name = "Facebook"');
            db.run('UPDATE referral_sources SET total_leads = 1 WHERE name = "Google Ads"');

            setTimeout(() => {
                console.log('\n╔════════════════════════════════════════╗');
                console.log('║   INITIALIZATION COMPLETE!             ║');
                console.log('╚════════════════════════════════════════╝\n');
                console.log('✓ Database initialized with tables');
                console.log(`✓ ${sampleLeads.length} sample leads created`);
                console.log(`✓ ${sampleDeals.length} sample deals created`);
                console.log(`✓ ${needCount} items needed added`);
                console.log(`✓ Referral sources configured\n`);
                console.log('Login credentials:');
                console.log('  Username: aryeh');
                console.log('  Password: password123\n');
                console.log('You can now start the CRM Dashboard!\n');
                
                db.close();
                process.exit(0);
            }, 1000);
        }, 1000);
    }, 500);
}

// Run initialization
initializeDatabase();
