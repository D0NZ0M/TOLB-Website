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

## Step 1. Copy these files

Put this folder where you keep the site (the folder you run `npx wrangler deploy` from). It replaces your old `index.html`, `style.css` and `script.js` (they're now inside `public/`). Keep a backup of the old folder first.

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

## Step 5. Create the database

In a terminal inside this folder:

```
npm install -D wrangler@latest
npx wrangler login
npx wrangler d1 create tolb
```

Copy the `database_id` it prints into `wrangler.jsonc` (replace `REPLACE_WITH_YOUR_D1_DATABASE_ID`). Then:

```
npx wrangler d1 migrations apply tolb --remote
```

## Step 6. Add the secrets

Run each line, and paste the value when it asks:

```
npx wrangler secret put DISCORD_CLIENT_ID
npx wrangler secret put DISCORD_CLIENT_SECRET
npx wrangler secret put TWITCH_CLIENT_ID
npx wrangler secret put TWITCH_CLIENT_SECRET
```

Never paste these secrets into a file, a chat or Discord.

## Step 7. Deploy

```
npx wrangler deploy
```

Then in the Cloudflare dashboard, check **Workers & Pages → tolb → Settings → Domains & Routes** has `tolb.stream`. Add `www.tolb.stream` there too so "www" works.

Note: the Worker is named `tolb` in `wrangler.jsonc`. If your existing Worker has a different name, change `"name"` to match it so it updates the same site instead of creating a new one.

## Step 8. Try it

1. Go to `tolb.stream/dashboard` → Sign in with Discord. You're an admin, so you get in even without the role.
2. Fill in your profile, Twitch username and schedule → **Save**.
3. Open `tolb.stream/creator/<your page address>`.
4. Go live on Twitch, wait 2-3 minutes, and check `tolb.stream/live`.

## Notes

- Live status is Twitch only for now. YouTube and Kick links show on pages but don't power the LIVE badge yet.
- Creators type their Twitch username; the site doesn't make them prove they own it. Since you vet everyone, that's fine to start. Twitch sign-in to verify ownership can be added later.
- Schedules show in the creator's own time zone (for example "7 PM – 10 PM (EST)").
- All of this runs on Cloudflare's free plan (Workers + D1 + cron).
