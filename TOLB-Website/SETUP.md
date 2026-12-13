# TOLB website: setup guide

This folder is your whole website. It now has:

- **Homepage** (`public/index.html`) with your fixes, a live creator directory and an "apply" box.
- **Creator pages** at `tolb.stream/creator/<name>` with picture, bio, main games, Twitch/YouTube/Kick links, weekly schedule, LIVE indicator, featured video, community and extra social links.
- **Live Now** at `tolb.stream/live`, showing every approved creator who is live on Twitch (checked every 2 minutes).
- **Creator dashboard** at `tolb.stream/dashboard`: creators sign in with Discord, edit their profile and toggle schedule days on/off.
- **Admin page** at `tolb.stream/admin` (only you): see every creator and hide/show pages instantly.

## How approval works

You approve creators in Discord, not on the website.

1. A member applies in your Discord (for example a `#creator-applications` channel).
2. You vet them. If they pass, give them a role such as **TOLB Creator**.
3. They go to `tolb.stream/dashboard` and click **Sign in with Discord**. The site checks they're in your server and have that role. If yes, their page is created and they can edit it. If no, they see "not approved yet".

To remove someone: take the role away (their page goes away the next time they sign in) and, to remove it right now, click **Hide** on `tolb.stream/admin`.

Everything below is a one-time setup. It takes about 30 minutes.

---

## Step 1. Find your Worker in Cloudflare

1. Sign in at https://dash.cloudflare.com and click **Workers & Pages** in the left menu.
2. Click the one that serves tolb.stream. Note its **name** (top of the page).
3. Check the icon/label: it should say **Worker**. (If it says **Pages**, stop and tell Claude, the steps differ.)
4. Open **Settings → Build**. You should see your GitHub repository connected there. Note the repo name and branch (usually `main`).
5. Open `wrangler.jsonc` in this folder and check `"name"` matches your Worker's exact name (yours is `tolb-website`, already set).

## Step 2. Get your Discord IDs

1. In Discord: **User Settings → Advanced → Developer Mode** on.
2. Right-click your server icon → **Copy Server ID**.
3. **Server Settings → Roles** → create a role called `TOLB Creator` (if you don't have one) → right-click it → **Copy Role ID**.
4. Right-click your own name → **Copy User ID**.
5. Open `wrangler.jsonc` and paste them into `DISCORD_GUILD_ID`, `DISCORD_CREATOR_ROLE_ID` and `ADMIN_DISCORD_IDS`.

## Step 3. Create a Discord app (for "Sign in with Discord")

1. Go to https://discord.com/developers/applications → **New Application** → name it `TOLB`.
2. Open **OAuth2**. Copy the **Client ID**. Click **Reset Secret** and copy the **Client Secret**.
3. Under **Redirects**, add exactly: `https://tolb.stream/auth/discord/callback` → **Save**.

## Step 4. Create a Twitch app (for the LIVE indicator)

1. Go to https://dev.twitch.tv/console/apps (sign in with Twitch, two-factor must be on) → **Register Your Application**.
2. Name: `TOLB Live`. OAuth Redirect URL: `https://tolb.stream`. Category: **Website Integration**. Client type: **Confidential**.
3. Open it, copy the **Client ID**, click **New Secret** and copy it.

## Step 5. Create the database (in the Cloudflare dashboard)

1. Left menu: **Storage & databases → D1 SQL database → Create**. Name it `tolb` → **Create**.
2. On the database page, copy the **Database ID** and paste it into `wrangler.jsonc` in place of `REPLACE_WITH_YOUR_D1_DATABASE_ID`.
3. Open the database's **Console** tab. Open `migrations/0001_init.sql` from this folder in Notepad, copy everything, paste it into the console and click **Execute**. You should see the tables `creators`, `sessions` and `kv` appear.

## Step 6. Add the secrets (in the Cloudflare dashboard)

1. **Workers & Pages →** your Worker **→ Settings → Variables and Secrets → Add**.
2. Add these four, each with **Type: Secret**:
   - `DISCORD_CLIENT_ID`
   - `DISCORD_CLIENT_SECRET`
   - `TWITCH_CLIENT_ID`
   - `TWITCH_CLIENT_SECRET`
3. Click **Deploy** (or Save) after adding them.

Never put these secrets in `wrangler.jsonc` or on GitHub. The other settings (server id, role id, your user id) are fine in `wrangler.jsonc` because they aren't secret.

## Step 7. Push to GitHub (this deploys the site)

Your Worker rebuilds automatically every time GitHub gets new files.

**Using the GitHub website:**
1. Open your repo on github.com.
2. **Add file → Upload files**.
3. From `H:\Websites\TOLB-Website`, drag in the folders `public`, `src`, `migrations` and the files `wrangler.jsonc`, `.gitignore` and `SETUP.md`. (Dragging folders keeps them as folders.)
4. Commit message: `TOLB creator pages and Live Now` → **Commit changes**.

**Using GitHub Desktop:** it will show the new files as changes. Write the same message, **Commit to main**, then **Push origin**.

Then back in Cloudflare: your Worker **→ Deployments** (or **Builds**) shows the new build. Wait for the green check. If it fails, copy the build log and send it to Claude.

Last, under your Worker **→ Settings → Domains & Routes → Add → Custom domain**, add `www.tolb.stream` so "www" works too.

## Step 8. Try it

1. Go to `tolb.stream` and refresh. You should see LIVE NOW and CREATOR LOGIN in the top menu.
2. Go to `tolb.stream/dashboard` → Sign in with Discord. You're an admin, so you get in even without the role.
3. Fill in your profile, Twitch username and schedule → **Save**.
4. Open `tolb.stream/creator/<your page address>`.
5. Go live on Twitch, wait 2-3 minutes, and check `tolb.stream/live`.

## Notes

- Live status is Twitch only for now. YouTube and Kick links show on pages but don't power the LIVE badge yet.
- Creators type their Twitch username; the site doesn't make them prove they own it. Since you vet everyone, that's fine to start. Twitch sign-in to verify ownership can be added later.
- Schedules show in the creator's own time zone (for example "7 PM – 10 PM (EST)").
- All of this runs on Cloudflare's free plan (Workers + D1 + cron).
