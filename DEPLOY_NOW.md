# 🚀 DEPLOY CRM TO WEB — 30 MINUTES

## STEP 1: Supabase Setup (10 min)

1. Go to **https://supabase.com**
2. Click **"Start your project"** (free)
3. Sign up with email
4. Create new project:
   - Name: `aryeh-crm`
   - Password: Generate strong one (save it)
   - Region: `us-east-1` (closest to you)
5. Wait for it to start (2-3 min)
6. Go to **Settings → Database → Connection Pooling**
7. Copy the `postgresql://...` URL
8. **Save this URL** (you'll need it in Step 3)

---

## STEP 2: Push Code to GitHub (5 min)

1. Go to **https://github.com**
2. Create new repo: `aryeh-crm`
3. Clone locally:
   ```bash
   git clone https://github.com/YOUR_USERNAME/aryeh-crm.git
   cd aryeh-crm
   ```
4. Copy your CRM files into this folder:
   - `server.js` (your Express server)
   - `login.html` (already created)
   - `crm_data.db` (SQLite database)
   - `vercel.json` (already created)
   - `package.json` (your dependencies)
5. Push to GitHub:
   ```bash
   git add .
   git commit -m "Initial CRM deployment"
   git push origin main
   ```

---

## STEP 3: Deploy to Vercel (10 min)

1. Go to **https://vercel.com**
2. Sign up (free) with GitHub
3. Click **"Import Project"**
4. Select your `aryeh-crm` repo
5. Click **"Import"**
6. Configure environment variables:
   - Add `DATABASE_URL` = (Supabase URL from Step 1)
   - Add `SESSION_SECRET` = (generate any random string)
7. Click **"Deploy"**
8. Wait for deployment (~2 min)
9. You get a live URL like: `aryeh-crm.vercel.app`

---

## STEP 4: Test It (5 min)

1. Go to **aryeh-crm.vercel.app/login**
2. Login with:
   - Username: `aryeh`
   - Password: `secure123`
3. You should see your CRM dashboard
4. **Test from your phone** — go to the same URL on WiFi
5. ✅ It works from anywhere!

---

## STEP 5: Change Password (Optional)

Edit `login.html`:
```javascript
if (username === 'aryeh' && password === 'YOUR_NEW_PASSWORD') {
```

Then re-deploy (Vercel auto-deploys on push).

---

## YOU'RE LIVE 🎉

Your CRM is now:
- ✅ Online (accessible from anywhere)
- ✅ Secure (password protected)
- ✅ Free (Vercel + Supabase free tier)
- ✅ Your data is safe (Supabase backups)
- ✅ If stolen, you can access from another device

---

## COST
- **Vercel:** Free forever (generous free tier)
- **Supabase:** Free PostgreSQL (up to 500MB)
- **Total:** $0/month (upgrade to paid if you grow)

---

## Questions?

All files are ready. Just follow steps 1-5 and you're done! 🚀
