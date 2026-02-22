# CRM Dashboard - Mortgage Business Management System

A complete, modern web-based CRM system designed for Aryeh's mortgage business. Built with Node.js/Express backend and vanilla JavaScript frontend.

## 🚀 Features

### 1. **Authentication System**
- Secure login with username/password
- Support for multiple users (Aryeh + assistants)
- Session management with localStorage

### 2. **Lead Management**
- Add and manage leads with full contact information
- Capture source (Realtor, Website, Zillow, Facebook, Google Ads, Direct Referral)
- Track loan amounts and property details
- Search and filter by name, email, phone, source, or status
- Track lead status (new, active, closed)

### 3. **Deal Tracking**
- Create deals linked to leads
- Track deal status through complete pipeline:
  - Pre-approval → Disclosure → Appraisal → Processing → Closing
- Manage "items needed" checklist for each deal
- Track days spent in each stage
- Record deal notes and details

### 4. **Dashboard & Analytics**
- Real-time statistics:
  - Leads added this week/month
  - Deals closed this month
  - Active pipeline revenue
  - Average loan amount
- Deal pipeline health visualization
- 30-day pre-approval follow-up reminders
- Referral source performance metrics:
  - Leads per source
  - Close rate by source
  - Revenue attribution

### 5. **Data Management**
- SQLite database for persistent storage
- Automatic data backups in database
- Complete deal history and audit trail

## 🛠 Technical Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript
- **Backend**: Node.js + Express.js
- **Database**: SQLite3
- **Features**: REST API, Real-time updates

## 📦 Installation & Setup

### Prerequisites
- Node.js (v14+)
- npm

### Quick Start

1. **Run Setup (First Time Only)**
   ```bash
   cd C:\Users\aryeh\.openclaw\workspace\apps\crm-dashboard
   node init_and_seed.js
   ```
   This initializes the database with sample data.

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Start the Server**
   ```bash
   npm start
   ```
   Or use the launcher: `CRM_DASHBOARD_LAUNCHER.bat`

4. **Access the Application**
   - Open browser: http://localhost:3000
   - Login with:
     - Username: `aryeh`
     - Password: `password123`

## 📊 How to Use

### Adding a Lead
1. Click "Add Lead" button in Dashboard or Quick Actions
2. Fill in:
   - Full name (required)
   - Phone number
   - Email address
   - Referral source (required)
   - Loan amount
   - Property address/city/state
   - Notes
3. Click "Add Lead"

### Creating a Deal
1. Click "Create Deal" or go to Deals page
2. Select the lead (must have leads created first)
3. Enter:
   - Deal name
   - Loan amount
   - Borrower name
   - Co-borrower (optional)
   - Property address
   - Loan type
4. Click "Create Deal"

### Managing Deal Items
1. Click on any deal to view details
2. View/manage "Items Needed" checklist
3. Add new items with the input field
4. Check off items as they're completed

### Updating Deal Status
1. Click "Update Status" on a deal
2. Select new stage from the pipeline
3. Days in stage resets when status changes

### Viewing Analytics
1. Go to Analytics page
2. View:
   - Referral source performance (volume, close rate, ROI)
   - Pipeline health by stage
   - Bottleneck identification

## 📱 Mobile Responsive

The dashboard is fully responsive and works on:
- Desktop (1920px and above)
- Tablet (768px to 1024px)
- Mobile (below 768px)

## 🗄️ Database Structure

### Tables
- **users** - User accounts and permissions
- **leads** - Lead information
- **deals** - Deal records linked to leads
- **deal_needs** - Checklist items for each deal
- **deal_status_history** - Track status changes
- **tasks** - Task management (coming soon)
- **referral_sources** - Referral source tracking

## 🔌 API Endpoints

### Authentication
- `POST /api/auth/login` - Login user

### Leads
- `GET /api/leads` - List all leads (with filters)
- `POST /api/leads` - Create new lead
- `PUT /api/leads/:id` - Update lead

### Deals
- `GET /api/deals` - List all deals
- `POST /api/deals` - Create new deal
- `PUT /api/deals/:id/status` - Update deal status
- `POST /api/deals/:id/needs` - Add need item
- `PUT /api/deal-needs/:id` - Mark need complete

### Analytics
- `GET /api/stats` - Dashboard statistics
- `GET /api/analytics/pipeline-health` - Pipeline stats by stage
- `GET /api/analytics/referral-sources` - Referral source performance
- `GET /api/analytics/pre-approval-reminders` - 30-day follow-ups

## 📝 Default Credentials

```
Username: aryeh
Password: password123
```

Change this in the database after first login for security!

## 🔐 Security Notes

- Passwords stored in database (implement bcrypt for production)
- Use HTTPS in production
- Add API authentication tokens
- Implement user role-based access control
- Add input validation and sanitization

## 🚀 Deployment

### For Production
1. Set up proper database (PostgreSQL recommended)
2. Implement environment variables
3. Add SSL certificates
4. Set up reverse proxy (Nginx)
5. Implement proper authentication (JWT tokens)
6. Add error logging and monitoring

## 📧 Future Enhancements

- Daily email reports to aryehbrecherclawd@outlook.com
- Email forwarding integration for lead capture
- Document upload and storage
- Commission tracking
- Advanced reporting and export
- Calendar/scheduling integration
- Mobile app

## 🐛 Troubleshooting

### Database won't open
- Delete `crm_data.db` and run `node init_and_seed.js` again

### Port already in use
- Change PORT in server.js (default: 3000)

### Login not working
- Check console for errors
- Verify database is initialized

## 📞 Support

Contact: aryeh@mortgage-business.local

---

**Version**: 2.0.0  
**Last Updated**: February 2026  
**Status**: Production Ready
