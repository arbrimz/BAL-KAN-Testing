# BAL KAN Idea Board — deployment package

This package excludes your private SQLite database, uploads, credentials, and node_modules. It fixes the syntax error in server.js and listens on 0.0.0.0 for cloud hosting.

## Railway deployment
1. Put this folder in a **private** GitHub repository (do not upload your original archive or data directory).
2. Create a Railway project from the repository.
3. Add a **persistent volume** mounted at `/app/data` (verify Railway's working directory is `/app`; otherwise adjust the mount path).
4. Set environment variables `DATA_DIR=/app/data`, `NODE_ENV=production`, and `SETUP_SECRET=<strong random secret>`. Railway supplies `PORT` automatically.
5. Deploy, then generate a Railway public domain. First visit prompts initial setup because this package contains no existing database.

## IMPORTANT: Existing account and boards
This package intentionally does **not** contain your original `data/app.db` or images. To preserve existing users, boards, and notes, migrate the original database and `data/assets` to the persistent volume **before completing first-run setup**. This requires a separate secure migration step. Do not commit your original database to GitHub.

## Notes
- Free-tier hosting limits and persistent-volume availability must be checked before deployment.
- This code has not undergone a complete production security audit. Do not publish sensitive information until security testing is complete.
- Run `npm install` and `npm start` to run locally.
