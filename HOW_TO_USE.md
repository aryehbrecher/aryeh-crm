# 🐾 Aryeh's CRM Dashboard - How to Use

## Quick Start

### 1. Start the Dashboard
Open PowerShell or Command Prompt and run:
```
cd "C:\Users\aryeh\.openclaw\workspace\apps\crm-dashboard"
npm start
```

### 2. Open in Browser
Go to: **http://localhost:3000**

### 3. View Your Data
- **📊 Dashboard** - Overview stats and key metrics
- **👥 Realtors** - All your realtor contacts with performance data
- **📋 Active Deals** - Current mortgage & pharmbills deals
- **📈 Referrals** - Referral source tracking and performance
- **📝 Pre-Approvals** - Pre-approved borrowers with expiration dates

## Features

✅ **Auto-refreshes** - Updates every 5 minutes automatically  
✅ **Search & Filter** - Find specific contacts, deals, or data instantly  
✅ **Mobile Friendly** - Works on phone, tablet, computer  
✅ **Real-time Data** - Reads directly from your CRM markdown files  
✅ **Clean Interface** - Professional, easy-to-read tables and stats  

## What Data It Shows

### Dashboard Stats
- Total realtors, active deals, pre-approvals
- Mortgage vs pharmbills deal counts
- Referral source counts

### Realtors Page
- Contact info (name, company, phone, email)
- Performance tier (A+, A, B, C)
- Total deals together
- Last contact date

### Deals Pages
- **Mortgage Deals**: Active loan files and status
- **Pharmbills Deals**: Active pharmbills client work
- Client names, status, start dates, days active

### Referrals Page
- Referral source names and types
- Total referrals sent vs closed
- Success rates and total volume
- Performance tracking

### Pre-Approvals Page
- Borrower names and contact info
- Approval amounts and programs
- Issue and expiration dates

## How to Stop the Dashboard
In the PowerShell window where it's running, press **Ctrl+C**

## Troubleshooting

**Can't access localhost:3000?**
- Make sure the server is running (you should see "🐾 Aryeh's CRM Dashboard running...")
- Check that no other app is using port 3000

**No data showing?**
- Verify your CRM files are in: `C:\Users\aryeh\.openclaw\workspace\crm\`
- Click the "Refresh Data" button
- Check that your .md files follow the expected format

**Need to restart?**
1. Press Ctrl+C to stop
2. Run `npm start` again

## Built by Claw 🐾
This dashboard automatically reads your CRM markdown files and presents them in a beautiful, searchable web interface. No programming knowledge needed - just start it up and view your data!