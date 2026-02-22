/**
 * Email Parser Cron Job
 * Fetches unread emails from Outlook (via Maton API) every 15 minutes
 * Parses lead information and auto-inserts into CRM database
 * Marks emails as read after processing
 */

const { Pool } = require('pg');
const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

// Configuration
const MATON_API_KEY = process.env.MATON_API_KEY || 'Bfb8xuZmZ4vpiswuh5PEJbS7GEyGyjTiUkdzZfzq7PUSFJiEE3gOW2Cb97TtY6WdPocXuMcMYN2xbhrfuJAWLP1oU3wAUnTj9dE';
const MATON_GATEWAY = process.env.MATON_API_GATEWAY || 'https://gateway.maton.ai';
const POLL_INTERVAL = 15 * 60 * 1000; // 15 minutes

// PostgreSQL pool
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false
    }
});

// Log file for debugging
const LOG_FILE = path.join(__dirname, 'email-parser.log');

function log(message, error = null) {
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] ${message}\n`;
    console.log(logEntry);
    fs.appendFileSync(LOG_FILE, logEntry);
    if (error) {
        fs.appendFileSync(LOG_FILE, `Error: ${error.message}\n`);
    }
}

// Fetch unread emails from Outlook
async function fetchUnreadEmails() {
    try {
        const response = await fetch(
            `${MATON_GATEWAY}/outlook/v1.0/me/mailFolders/inbox/messages?$filter=isRead eq false&$top=20`,
            {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${MATON_API_KEY}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        if (!response.ok) {
            throw new Error(`API returned status ${response.status}`);
        }

        const data = await response.json();
        log(`Fetched ${data.value ? data.value.length : 0} unread emails`);
        return data.value || [];
    } catch (error) {
        log(`Failed to fetch emails`, error);
        return [];
    }
}

// Extract lead information from email
function parseLeadFromEmail(email) {
    const subject = email.subject || '';
    const body = email.bodyPreview || '';
    const from = email.from?.emailAddress?.address || '';

    // Simple pattern matching for lead info
    // Format: "FW: [Name] - [Loan Amount] - [Property Info]"
    const leadInfo = {
        name: null,
        email: from,
        phone: null,
        loan_amount: null,
        property_address: null,
        source: 'Email'
    };

    // Extract name from subject or body
    const nameMatch = subject.match(/^FW:\s*([^-]+)/i) || body.match(/Borrower:\s*([^\n]+)/i);
    if (nameMatch) {
        leadInfo.name = nameMatch[1].trim();
    }

    // Extract loan amount
    const amountMatch = (subject + body).match(/\$([0-9,]+)/);
    if (amountMatch) {
        leadInfo.loan_amount = parseFloat(amountMatch[1].replace(/,/g, ''));
    }

    // Extract phone
    const phoneMatch = (subject + body).match(/(\d{3}[-.\s]?\d{3}[-.\s]?\d{4})/);
    if (phoneMatch) {
        leadInfo.phone = phoneMatch[1];
    }

    // Extract property address
    const addressMatch = body.match(/(?:Property|Address):\s*([^\n]+)/i);
    if (addressMatch) {
        leadInfo.property_address = addressMatch[1].trim();
    }

    return leadInfo;
}

// Insert lead into database
async function insertLead(leadInfo) {
    try {
        // Check if lead already exists
        const existing = await pool.query(
            'SELECT id FROM leads WHERE email = $1 OR (phone IS NOT NULL AND phone = $2)',
            [leadInfo.email, leadInfo.phone]
        );

        if (existing.rows.length > 0) {
            log(`Lead already exists: ${leadInfo.name} (${leadInfo.email})`);
            return existing.rows[0].id;
        }

        // Insert new lead
        const result = await pool.query(
            `INSERT INTO leads (name, email, phone, loan_amount, property_address, source)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id`,
            [leadInfo.name, leadInfo.email, leadInfo.phone, leadInfo.loan_amount, leadInfo.property_address, leadInfo.source]
        );

        log(`Lead inserted: ${leadInfo.name} (ID: ${result.rows[0].id})`);
        return result.rows[0].id;
    } catch (error) {
        log(`Failed to insert lead: ${leadInfo.name}`, error);
        return null;
    }
}

// Mark email as read
async function markEmailAsRead(emailId) {
    try {
        const response = await fetch(
            `${MATON_GATEWAY}/outlook/v1.0/me/messages/${emailId}`,
            {
                method: 'PATCH',
                headers: {
                    'Authorization': `Bearer ${MATON_API_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ isRead: true })
            }
        );

        if (!response.ok) {
            throw new Error(`Failed to mark email as read`);
        }
    } catch (error) {
        log(`Failed to mark email ${emailId} as read`, error);
    }
}

// Main processing function
async function processPendingEmails() {
    log('Starting email processing cycle...');

    try {
        const emails = await fetchUnreadEmails();

        if (emails.length === 0) {
            log('No unread emails to process');
            return;
        }

        for (const email of emails) {
            // Only process lead-related emails
            if (email.subject && (email.subject.includes('lead') || email.subject.includes('FW:'))) {
                const leadInfo = parseLeadFromEmail(email);

                // Only insert if we extracted a name
                if (leadInfo.name) {
                    await insertLead(leadInfo);
                    await markEmailAsRead(email.id);
                }
            }
        }

        log('Email processing cycle completed successfully');
    } catch (error) {
        log('Error during email processing cycle', error);
    }
}

// Start polling
function startPolling() {
    log('Email parser cron started. Polling every 15 minutes...');
    
    // Process immediately on start
    processPendingEmails();

    // Then set interval
    setInterval(processPendingEmails, POLL_INTERVAL);
}

// Start if not in test mode
if (require.main === module) {
    startPolling();
}

module.exports = { processPendingEmails, parseLeadFromEmail };
