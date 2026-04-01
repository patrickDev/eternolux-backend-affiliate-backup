# 1. Save your buggy work on a feature branch
git checkout dev
git checkout -b feature/fix-bugs

# 2. Commit your local changes
git add .
git commit -m "WIP: Fixing bugs"
git push -u origin feature/fix-bugs

# 3. When bugs are fixed and tested locally
# Merge to dev
git checkout dev
git merge feature/fix-bugs
git push origin dev
# ✅ This will auto-deploy to dev-api.eternolux.com (via CI/CD)

# 4. Test on dev, then when ready, merge to staging
git checkout staging
git merge dev
git push origin staging
# ✅ This will auto-deploy to staging-api.eternolux.com

# 5. Test on staging, then when approved, merge to main
git checkout main
git merge staging
git push origin main
# ✅ This will auto-deploy to api.eternolux.com (production)



Now Deploy Each Environment
bash# Deploy staging (from staging branch)
git checkout staging
npx wrangler deploy --env staging

# Deploy dev (from dev branch)
git checkout dev
npx wrangler deploy --env dev

# Verify production is still working (from main)
git checkout main
npx wrangler deploy --env production



# Cloudflare ---
#deploy dev worker
git checkout dev
npx wrangler deploy --env dev

git checkout staging
npx wrangler deploy --env staging

git checkout main
npx wrangler deploy --env prod


 # Old note 

npm i drizzle-orm postgres
npm i drizzle-orm @libsql/client
npm i -D drizzle-kit

#push the code without doing migration
npx drizzle-kit push --config=drizzle.config.ts

# New command for realse 
pnpm run dev
pnpm exec opennextjs-cloudflare build
ls -la .open-next/worker.js
pnpm run deploy --env dev

# Cloudflare
npx wrangler tail eternolux-frontend-dev --format pretty  

# Turso 

# Authenticate
turso auth login

# List your databases
turso db list

# Connect to your EternoLux DB (replace with your actual db name)
turso db shell eternolux

# Or connect directly with the URL from your .env
turso db shell <DB_NAME>

# command Git
git remote add origin https://github.com/patrickDev/eternolux-backend.git
git branch -M main
git push -u origin main


# build and deploy
npm run build:cf  
npm run deploy:dev


npx drizzle-kit generate
npx drizzle-kit push 


# fix cloudflare deployement issue
 cd eternolux-backend
  rm pnpm-lock.yaml
  pnpm install
  git add pnpm-lock.yaml
  git commit -m "regenerate pnpm lockfile"




    
    pnpm wrangler secret put CLERK_SECRET_KEY --env prod