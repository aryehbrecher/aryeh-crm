/**
 * Daily Summary Email Service
 * Sends a summary of active deals and needed items via email
 * Scheduled for 8:00 AM and 5:00 PM daily
 */

const { Pool } = require('pg');
const nodemailer = require('nodemailer');
const cron = require('node-cron');
const fs = require('fs');
const path = require('path');

// Configuration
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false
    }
});

// Email configuration
const transporter = nodemailer.createTransport({
    service: 'outlook',
    auth: {
        user: process.env.EMAIL_USER || 'aryehbrecherclawd@outlook.com',
        pass: process.env.EMAIL_PASSWORD || '' // Use app-specific password
    }
});

// Log file
const LOG_FILE = path.join(__dirname, 'daily-summary.log');

function log(message, error = null) {
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] ${message}\n`;
    console.log(logEntry);
    fs.appendFileSync(LOG_FILE, logEntry);
    if (error) {
        fs.appendFileSync(LOG_FILE, `Error: ${error.message}\n`);
    }
}

// Get active deals with needs
async function getActiveDealsSummary() {
    try {
        const result = await pool.query(`
            SELECT 
                d.id,
                d.deal_name,
                d.borrower_name,
                d.status,
                d.loan_amount,
                l.name as lead_name,
                COUNT(dn.id) as items_needed,
                STRING_AGG(CASE WHEN NOT dn.completed THEN dn.item END, ', ') as pending_items
            FROM deals d
            LEFT JOIN leads l ON d.lead_id = l.id
            LEFT JOIN deal_needs dn ON d.id = dn.deal_id
            WHERE d.status IN ('pre-approval', 'in-progress', 'closing')
            GROUP BY d.id, d.deal_name, d.borrower_name, d.status, d.loan_amount, l.name
            ORDER BY d.updated_at DESC
        `);

        return result.rows;
    } catch (error) {
        log(`Failed to fetch active deals`, error);
        return [];
    }
}

// Generate HTML email
function generateEmailHTML(deals) {
    let html = `
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 900px; margin: 0 auto; padding: 20px; }
                .header { background-color: #1e40af; color: white; padding: 20px; border-radius: 5px; margin-bottom: 20px; }
                .deal { background-color: #f8f9fa; border-left: 4px solid #1e40af; padding: 15px; margin-bottom: 15px; border-radius: 3px; }
                .deal-header { font-weight: bold; font-size: 16px; margin-bottom: 8px; }
                .deal-info { font-size: 14px; margin-bottom: 8px; }
                .needs { background-color: #fff3cd; padding: 10px; border-radius: 3px; margin-top: 10px; }
                .needs-title { font-weight: bold; color: #856404; }
                .items { margin-top: 8px; color: #666; }
                .footer { margin-top: 30px; font-size: 12px; color: #999; border-top: 1px solid #ddd; padding-top: 10px; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h2>Mortgage CRM - Daily Deal Summary</h2>
                    <p>${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
                </div>
    `;

    if (deals.length === 0) {
        html += '<p><em>No active deals at this time.</em></p>';
    } else {
        html += `<p><strong>Active Deals: ${deals.length}</strong></p>`;

        deals.forEach(deal => {
            html += `
                <div class="deal">
                    <div class="deal-header">${deal.deal_name || 'Unnamed Deal'}</div>
                    <div class="deal-info">
                        <strong>Borrower:</strong> ${deal.borrower_name || 'N/A'}<br/>
                        <strong>Lead:</strong> ${deal.lead_name || 'N/A'}<br/>
                        <strong>Status:</strong> ${deal.status}<br/>
                        <strong>Loan Amount:</strong> $${parseFloat(deal.loan_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    ${deal.items_needed > 0 ? `
                        <div class="needs">
                            <div class="needs-title">⚠️ Items Needed (${deal.items_needed}):</div>
                            <div class="items">${deal.pending_items ? deal.pending_items.split(', ').map(item => `• ${item}`).join('<br/>') : 'None'}</div>
                        </div>
                    ` : ''}
                </div>
            `;
        });
    }

    html += `
                <div class="footer">
                    <p>This is an automated summary from your Mortgage CRM Dashboard.</p>
                    <p>Login to the dashboard for more details: <a href="https://aryeh-crm.vercel.app">aryeh-crm.vercel.app</a></p>
                </div>
            </div>
        </body>
        </html>
    `;

    return html;
}

// Send daily summary
async function sendDailySummary() {
    try {
        log('Generating daily summary...');

        const deals = await getActiveDealsSummary();
        const html = generateEmailHTML(deals);

        const mailOptions = {
            from: process.env.EMAIL_USER || 'aryehbrecherclawd@outlook.com',
            to: process.env.EMAIL_USER || 'aryehbrecherclawd@outlook.com',
            subject: `CRM Daily Summary - ${new Date().toLocaleDateString()}`,
            html: html
        };

        const info = await transporter.sendMail(mailOptions);
        log(`Daily summary email sent successfully (Message ID: ${info.messageId})`);
    } catch (error) {
        log(`Failed to send daily summary email`, error);
    }
}

// Schedule cron jobs
function scheduleDailySummaries() {
    // 8:00 AM EST
    cron.schedule('0 8 * * *', () => {
        log('Running 8 AM daily summary...');
        sendDailySummary();
    }, {
        timezone: "America/New_York"
    });

    // 5:00 PM EST
    cron.schedule('0 17 * * *', () => {
        log('Running 5 PM daily summary...');
        sendDailySummary();
    }, {
        timezone: "America/New_York"
    });

    log('Daily summary service started. Scheduled for 8:00 AM and 5:00 PM EST');
}

// Start service
if (require.main === module) {
    scheduleDailySummaries();
}

module.exports = { sendDailySummary, getActiveDealsSummary };
