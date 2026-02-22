const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = path.join(__dirname, 'crm_data.db');

// Sample data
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

const sampleNeeds = [
    { deal_id: 1, item: 'W-2 forms (2 years)' },
    { deal_id: 1, item: 'Pay stubs (recent 2 months)' },
    { deal_id: 1, item: 'Tax returns (2 years)' },
    { deal_id: 1, item: 'Bank statements (2 months)', completed: true },
    { deal_id: 2, item: 'Employment verification' },
    { deal_id: 2, item: 'Credit authorization form', completed: true },
    { deal_id: 3, item: 'Appraisal inspection scheduled', completed: true },
    { deal_id: 3, item: 'Title search completed', completed: true },
    { deal_id: 4, item: 'Final underwriting approval' },
    { deal_id: 4, item: 'Clear to close document' }
];

function seedDatabase() {
    const db = new sqlite3.Database(DB_PATH, (err) => {
        if (err) {
            console.error('Error opening database:', err);
            return;
        }
        
        console.log('Connected to database, seeding with sample data...\n');
        
        db.serialize(() => {
            // Clear existing data
            db.run('DELETE FROM deal_needs');
            db.run('DELETE FROM deal_status_history');
            db.run('DELETE FROM deals');
            db.run('DELETE FROM leads');
            
            // Insert leads
            let leadIds = [];
            sampleLeads.forEach((lead, index) => {
                db.run(
                    `INSERT INTO leads (name, phone, email, source, status, loan_amount, property_address, property_city, property_state)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [lead.name, lead.phone, lead.email, lead.source, lead.status, lead.loan_amount, 
                     lead.property_address, lead.property_city, lead.property_state],
                    function(err) {
                        if (err) console.error('Error inserting lead:', err);
                        leadIds[index] = this.lastID;
                    }
                );
            });
            
            // Wait a moment then insert deals
            setTimeout(() => {
                sampleDeals.forEach(deal => {
                    db.run(
                        `INSERT INTO deals (lead_id, deal_name, loan_amount, borrower_name, co_borrower_name, 
                         property_address, loan_type, status, interest_rate, pre_approval_date, days_in_stage)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)`,
                        [deal.lead_id, deal.deal_name, deal.loan_amount, deal.borrower_name, deal.co_borrower_name,
                         deal.property_address, deal.loan_type, deal.status, deal.interest_rate, 0],
                        function(err) {
                            if (err) console.error('Error inserting deal:', err);
                            
                            // Insert associated needs
                            sampleNeeds.forEach(need => {
                                if (need.deal_id === deal.lead_id) {
                                    db.run(
                                        `INSERT INTO deal_needs (deal_id, item, completed)
                                         VALUES (?, ?, ?)`,
                                        [this.lastID, need.item, need.completed ? 1 : 0],
                                        (err) => {
                                            if (err) console.error('Error inserting need:', err);
                                        }
                                    );
                                }
                            });
                        }
                    );
                });
                
                // Update referral source stats
                db.run('UPDATE referral_sources SET total_leads = 2 WHERE name = "Realtor"');
                db.run('UPDATE referral_sources SET total_leads = 1 WHERE name = "Website"');
                db.run('UPDATE referral_sources SET total_leads = 2 WHERE name = "Direct Referral"');
                db.run('UPDATE referral_sources SET total_leads = 1 WHERE name = "Zillow"');
                db.run('UPDATE referral_sources SET total_leads = 1 WHERE name = "Facebook"');
                db.run('UPDATE referral_sources SET total_leads = 1 WHERE name = "Google Ads"');
                
                setTimeout(() => {
                    console.log('\n✓ Sample data loaded successfully!');
                    console.log('\nTest Data Summary:');
                    console.log(`  - ${sampleLeads.length} leads created`);
                    console.log(`  - ${sampleDeals.length} deals created`);
                    console.log(`  - Deals across all pipeline stages`);
                    console.log(`  - Multiple referral sources represented`);
                    console.log('\nYou can now log in with:');
                    console.log('  Username: aryeh');
                    console.log('  Password: password123');
                    console.log('\n');
                    db.close();
                    process.exit(0);
                }, 1000);
            }, 500);
        });
    });
}

// Run the seed function
seedDatabase();
