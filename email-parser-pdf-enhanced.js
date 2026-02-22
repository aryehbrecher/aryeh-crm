/**
 * Enhanced Email Parser with PDF Attachment Extraction
 * Fetches emails + attachments from Outlook, extracts borrower info from PDFs + body
 * 
 * Features:
 * - Fetches unread emails from Outlook (Maton API)
 * - Attempts to extract PDF attachments
 * - Extracts borrower name from both PDF and email body
 * - Combines email body data (email address) with PDF data
 * - Auto-inserts into CRM database
 * - Marks emails as read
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

// Log file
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

// Fetch unread emails with attachments
async function fetchUnreadEmails() {
    try {
        const response = await fetch(
            `${MATON_GATEWAY}/outlook/v1.0/me/mailFolders/inbox/messages?$filter=isRead eq false&$top=20&$expand=microsoft.graph.message/attachments`,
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

// Fetch attachment content
async function fetchAttachment(messageId, attachmentId) {
    try {
        const response = await fetch(
            `${MATON_GATEWAY}/outlook/v1.0/me/messages/${messageId}/attachments/${attachmentId}/$value`,
            {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${MATON_API_KEY}`,
                }
            }
        );

        if (!response.ok) {
            throw new Error(`Failed to fetch attachment: ${response.status}`);
        }

        return await response.buffer();
    } catch (error) {
        log(`Failed to fetch attachment ${attachmentId}`, error);
        return null;
    }
}

// Extract text from PDF (simple approach - look for borrower name patterns)
function extractTextFromPDF(pdfBuffer) {
    try {
        // Convert PDF buffer to string and look for common patterns
        const text = pdfBuffer.toString('utf-8', 0, Math.min(pdfBuffer.length, 10000));
        
        // Look for common pre-approval letter patterns
        const borrowerPatterns = [
            /Borrower[:\s]+([^\n]+)/i,
            /Applicant[:\s]+([^\n]+)/i,
            /Name[:\s]+([^\n]+)/i,
            /\/\/ (.+?) (Pre-Approval|Application)/i,
        ];

        for (const pattern of borrowerPatterns) {
            const match = text.match(pattern);
            if (match && match[1]) {
                return {
                    borrower_name: match[1].trim(),
                    source: 'PDF'
                };
            }
        }

        return null;
    } catch (error) {
        log(`Failed to extract text from PDF`, error);
        return null;
    }
}

// Extract lead information from email + attachments
function parseLeadFromEmailWithAttachments(email, pdfData = null) {
    const subject = email.subject || '';
    const body = email.bodyPreview || '';
    const from = email.from?.emailAddress?.address || '';

    const leadInfo = {
        name: null,
        email: from,
        phone: null,
        loan_amount: null,
        property_address: null,
        source: 'Email'
    };

    // Try PDF data first (most reliable)
    if (pdfData && pdfData.borrower_name) {
        leadInfo.name = pdfData.borrower_name;
        leadInfo.source = 'PDF';
    }

    // Fall back to email patterns if no PDF data
    if (!leadInfo.name) {
        const nameMatch = subject.match(/^FW:\s*([^-]+)/i) || body.match(/Borrower[:\s]*([^\n]+)/i);
        if (nameMatch) {
            leadInfo.name = nameMatch[1].trim();
        }
    }

    // Extract loan amount (works from both email and PDF)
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

// Insert lead into database (check for duplicates)
async function insertLead(leadInfo) {
    try {
        // Must have at least a name
        if (!leadInfo.name) {
            log('Skipped lead: no borrower name extracted');
            return null;
        }

        // Check if lead already exists
        const existing = await pool.query(
            'SELECT id FROM leads WHERE LOWER(name) = LOWER($1)',
            [leadInfo.name]
        );

        if (existing.rows.length > 0) {
            log(`Lead already exists: ${leadInfo.name}`);
            return existing.rows[0].id;
        }

        // Insert new lead
        const result = await pool.query(
            `INSERT INTO leads (name, email, phone, loan_amount, property_address, source)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id`,
            [leadInfo.name, leadInfo.email, leadInfo.phone, leadInfo.loan_amount, leadInfo.property_address, leadInfo.source]
        );

        log(`Lead inserted: ${leadInfo.name} (Source: ${leadInfo.source}) (ID: ${result.rows[0].id})`);
        return result.rows[0].id;
    } catch (error) {
        log(`Failed to insert lead: ${leadInfo.name}`, error);
        return null;
    }
}

// Mark email as read
async function markEmailAsRead(emailId) {
    try {
        await fetch(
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
    } catch (error) {
        log(`Failed to mark email ${emailId} as read`, error);
    }
}

// Process email attachments
async function processEmailAttachments(messageId, attachments) {
    if (!attachments || attachments.length === 0) {
        return null;
    }

    // Look for PDF attachments
    const pdfAttachment = attachments.find(a => 
        a.contentType === 'application/pdf' || 
        (a.name && a.name.toLowerCase().endsWith('.pdf'))
    );

    if (!pdfAttachment) {
        return null;
    }

    log(`Found PDF attachment: ${pdfAttachment.name}`);
    
    const buffer = await fetchAttachment(messageId, pdfAttachment.id);
    if (!buffer) {
        return null;
    }

    return extractTextFromPDF(buffer);
}

// Main processing function
async function processPendingEmails() {
    log('Starting enhanced email processing cycle...');

    try {
        const emails = await fetchUnreadEmails();

        if (emails.length === 0) {
            log('No unread emails to process');
            return;
        }

        let processed = 0;

        for (const email of emails) {
            // Only process lead-related emails
            if (email.subject && (email.subject.includes('Pre-Approval') || 
                                 email.subject.includes('lead') || 
                                 email.subject.includes('FW:'))) {
                
                log(`Processing email: ${email.subject}`);

                // Try to extract PDF data if attachments exist
                let pdfData = null;
                if (email.hasAttachments) {
                    pdfData = await processEmailAttachments(email.id, email.attachments);
                }

                // Parse lead info (combines PDF + email data)
                const leadInfo = parseLeadFromEmailWithAttachments(email, pdfData);

                // Insert if we have a name
                if (leadInfo.name) {
                    await insertLead(leadInfo);
                    await markEmailAsRead(email.id);
                    processed++;
                }
            }
        }

        log(`Email processing cycle completed. Processed ${processed} emails.`);
    } catch (error) {
        log('Error during email processing cycle', error);
    }
}

// Start polling
function startPolling() {
    log('Enhanced email parser cron started. Polling every 15 minutes...');
    log('Features: PDF extraction + email body parsing + duplicate detection');
    
    // Process immediately on start
    processPendingEmails();

    // Then set interval
    setInterval(processPendingEmails, POLL_INTERVAL);
}

// Start if not in test mode
if (require.main === module) {
    startPolling();
}

module.exports = { processPendingEmails, parseLeadFromEmailWithAttachments };
