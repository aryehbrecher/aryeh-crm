# CRM DEPLOYMENT SETUP — Free Tier

## Step 1: Supabase (Free PostgreSQL Database)

1. Go to **supabase.com**
2. Sign up (free account)
3. Create new project (free tier)
4. Wait for it to start (~2 min)
5. Go to **Settings → Database → Connection Pooling**
6. Copy the connection string

## Step 2: Update CRM for Web

We'll convert the SQLite database to Supabase PostgreSQL.

## Step 3: Deploy to Vercel (Free)

1. Go to **vercel.com**
2. Sign up with GitHub (or email)
3. Import your project
4. Set environment variables (Supabase connection string)
5. Deploy (1 click)
6. Get live URL

## Step 4: Add Login Page

Simple username/password (you can change it):
- Username: `aryeh`
- Password: (generate secure one)

## Result

Your CRM is now:
- ✅ Online (accessible from anywhere)
- ✅ Secure (password protected)
- ✅ Free (Vercel + Supabase free tiers)
- ✅ Backed up (Supabase handles backups)

---

## Timeline

- 10 min: Supabase setup
- 15 min: Add login + Vercel deployment
- 5 min: Test from phone/another computer
- **Total: 30 minutes to live**

---

**Want me to build the login page + deploy script?**
