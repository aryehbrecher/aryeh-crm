# Mortgage CRM Dashboard

A full-featured mortgage CRM for tracking leads, deals, and automating email workflows.

## Features

✅ **Lead Management** - Track all leads with contact info  
✅ **Deal Tracking** - Active deals with status updates  
✅ **Needs/Checklist** - Items required per deal  
✅ **Email Automation** - Auto-extract leads from Outlook emails  
✅ **Daily Summaries** - Automated deal status emails (8 AM & 5 PM)  
✅ **PostgreSQL** - Reliable cloud database  
✅ **Free Hosting** - Railway free tier ($0 cost)  

## Tech Stack

- **Frontend**: HTML/CSS/JavaScript (React-ready)
- **Backend**: Express.js (Node.js)
- **Database**: PostgreSQL
- **Email**: Nodemailer + Outlook
- **Automation**: Node Cron
- **API**: Maton (Outlook integration)

## Quick Start (Local Dev)

### Prerequisites
```bash
Node.js 18+
PostgreSQL locally (or use Supabase)
Npm packages
```

### 1. Install Dependencies
```bash
npm install
```

### 2. Set Environment Variables
Create `.env` file:
```
DATABASE_URL=postgresql://user:password@localhost:5432/crm_dev
EMAIL_USER=your_email@outlook.com
MATON_API_KEY=your_maton_key_here
NODE_ENV=development
```

### 3. Start Server
```bash
npm start
```

Server runs on `http://localhost:3000`

### 4. Login
- **Username**: `aryeh`
- **Password**: `password123`

## API Routes

```
POST   /api/login              - Authenticate
GET    /api/leads              - List all leads
POST   /api/leads              - Create new lead
GET    /api/deals              - List all deals
POST   /api/deals              - Create new deal
GET    /api/deals/:id/needs    - Get deal needs
POST   /api/deals/:id/needs    - Add need item
GET    /api/stats              - Dashboard stats
GET    /health                 - Health check
```

## Deployment to Railway

**See [RAILWAY_DEPLOYMENT_GUIDE.md](../../RAILWAY_DEPLOYMENT_GUIDE.md)**

Quick deploy:
1. Go to https://railway.app
2. Click "+ New Project"
3. Select "Existing GitHub Repo" → aryehbrecher/aryeh-crm
4. Railway auto-deploys with PostgreSQL

Live URL: `https://your-railway-url.up.railway.app`

## Services

### 1. Web Server (Express)
- Main API and static files
- Handles login, leads, deals, API calls
- Runs on port 3000

### 2. Email Parser (Cron)
- Fetches unread emails from Outlook (via Maton)
- Extracts lead info from email subjects/body
- Auto-inserts into database
- **Runs every 15 minutes**
- Marks emails as read after processing

### 3. Daily Summary (Node Cron)
- Generates HTML summary of active deals
- Queries database for pending items
- Sends email to aryehbrecherclawd@outlook.com
- **Scheduled**: 8:00 AM & 5:00 PM EST

## Database Schema

### Leads
```sql
id, name, phone, email, loan_amount, property_address, 
property_city, property_state, source, status, notes, 
created_at, updated_at
```

### Deals
```sql
id, lead_id, deal_name, loan_amount, status, borrower_name,
co_borrower_name, property_address, loan_type, interest_rate,
pre_approval_date, days_in_stage, notes, created_at, updated_at
```

### Deal Needs
```sql
id, deal_id, item, completed, due_date, created_at
```

### Users
```sql
id, username, password, name, email, role, created_at
```

### Referral Sources
```sql
id, name, description, total_leads, closed_deals, revenue, created_at
```

## Monitoring

### Local Logs
```bash
# Email parser logs
tail -f email-parser.log

# Daily summary logs
tail -f daily-summary.log
```

### Railway Dashboard
1. Go to Railway project
2. Click service (web/worker/mailer)
3. View **Logs** tab

## Troubleshooting

### Database Connection Error
```
Check DATABASE_URL in .env
Verify PostgreSQL is running
Test connection: psql -U user -d crm
```

### Email Parser Not Running
```
Check logs: tail email-parser.log
Verify Maton API key is correct
Test API: curl -H "Authorization: Bearer KEY" https://gateway.maton.ai/...
```

### Emails Not Sending
```
Verify EMAIL_USER & EMAIL_PASSWORD
For Outlook: Use App Password (not regular password)
Check nodemailer logs for SMTP errors
```

## Free Tier Limits

- **PostgreSQL**: 7 GB storage
- **Compute**: 500 hours/month
- **Network**: Included
- **Cost**: $0 (within limits)

## Next Steps

1. ✅ Code deployed to GitHub
2. 🔄 Connect Railway project
3. ⚙️ Set environment variables
4. 🚀 Deploy & verify
5. 📊 Test email automation
6. 💰 Monitor costs (free tier)

## Support

- Issues? Check [RAILWAY_DEPLOYMENT_GUIDE.md](../../RAILWAY_DEPLOYMENT_GUIDE.md)
- Logs available in Railway dashboard
- Email me issues at aryehbrecherclawd@outlook.com

## License

Proprietary - Aryeh Brecher's Mortgage CRM
