Bottt - Control Panel

Quick start:

1. Set credentials in `.env` (Twitter + TELEGRAM_TOKEN if you want Telegram polling).
2. Install dependencies:
   ```powershell
   cd "c:\Users\Lenovo\Desktop\Proyectos Propios\bots\bottt"
   npm install
   ```
3. Start server:
   ```powershell
   npm start
   ```
4. Open `http://localhost:3001/` and use the UI to upload tweets (text + image), start/stop queue, and select Telegram chat.

Notes:
- Uploaded images are stored in `uploads/` and entries appended to `tweets_data.txt`.
- The queue reads `tweets_data.txt` and supports optional per-item time using `[time:60000]` inside the text.
- Posting to Twitter requires valid keys in `.env` (API_KEY, API_SECRET, ACCESS_TOKEN, ACCESS_TOKEN_SECRET).

Performance tips for faster installs (useful on Render or CI):

- Use the provided `ci-install` script to prefer cached packages and skip audits:
   ```powershell
   npm run ci-install
   ```
- Add a `.npmrc` exists in the project that sets `prefer-offline=true` and disables audits to reduce network time.
- Puppeteer downloads a Chromium binary which is large. To avoid this on build servers or Render:
   - Option A: Set the environment variable `PUPPETEER_SKIP_DOWNLOAD=true` before `npm install`. This skips downloading Chromium.
   - Option B: Replace `puppeteer` with `puppeteer-core` and connect to a system/remote Chromium. This avoids the bundled download but requires a Chromium available at runtime.

Example to skip download in PowerShell:
```powershell
$env:PUPPETEER_SKIP_DOWNLOAD = 'true'; npm run ci-install
```

If you want, I can also prepare a `Dockerfile` or `render` build settings to cache `node_modules` between builds.

MongoDB integration
-------------------

- Add `MONGODB_URI` and optional `MONGODB_DBNAME` to your `.env` or Render environment variables. Example:

   `MONGODB_URI=mongodb+srv://christiansantacruzlopez_db_user:<db_password>@cluster0.l0deyep.mongodb.net/?retryWrites=true&w=majority`
   `MONGODB_DBNAME=botdb`

- The bot uses MongoDB to persist:
   - Per-chat per-command counts and last-run timestamps (collection `command_counts`).
   - Selected Telegram chat id (collection `settings`, key `selectedChat`).

- Behavior when MongoDB is unavailable:
   - The bot falls back to an in-memory cooldown map which prevents immediate repeated calls but does not persist across restarts.

- After adding `MONGODB_URI`, run:

```powershell
cd "c:\Users\Lenovo\Desktop\Proyectos Propios\bots\bottt"
npm install
```

Deploy notes for Render
-----------------------
- Add all env vars (Telegram, Twitter, MongoDB) to Render service settings.
- Use `npm start` as the start command.
- If you hit Telegram 429s during testing, increase the `cooldownMs` in `bot.js` for the affected commands.
