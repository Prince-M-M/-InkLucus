# InkLucus launch guide

This guide puts the latest version on your Hostinger server, creates the accounts, and launches the
Android and iPhone apps the recommended way: the apps open https://inklucus.com, so everything runs on
the server you already have.

Do the parts in order. Part A takes about 20 minutes, most of it waiting for the build.

---

## Part A: Update the server

### A1. Open the server terminal

Hostinger → **hPanel → VPS → your server → Browser terminal** (or SSH: `ssh root@YOUR_SERVER_IP`).
Paste each block below, press Enter, and wait for it to finish before pasting the next one.

### A2. Get the new code

```bash
cd /root/inklucus
git pull
```

You should see a list of changed files. If it says `Already up to date`, the code was already pulled.

If it refuses with *"Your local changes would be overwritten"*, someone edited files on the server.
Keep a copy of those edits and continue:

```bash
git stash && git pull
```

### A3. Fix the secrets (this is what stopped logins working)

`SESSION_SECRET` must be at least 32 characters; yours was 22. These commands make new random
secrets of the right length if (and only if) the current ones are too short. They never print the
secret on screen.

```bash
cd /root/inklucus
for KEY in SESSION_SECRET CRON_SECRET; do
  CUR=$(grep "^$KEY=" .env | cut -d= -f2- | tr -d '"')
  if [ ${#CUR} -lt 32 ]; then
    NEW=$(openssl rand -hex 32)
    if grep -q "^$KEY=" .env; then sed -i "s|^$KEY=.*|$KEY=$NEW|" .env; else echo "$KEY=$NEW" >> .env; fi
    echo "$KEY replaced (was ${#CUR} characters, now 64)"
  else
    echo "$KEY is fine (${#CUR} characters)"
  fi
done
```

Changing `SESSION_SECRET` logs everyone out once. That is expected.

### A4. Set up email (needed for "Forgot password")

Without this, password-reset emails cannot be sent. You can do it now or after launch; until then
admins can create reset links by hand (Part B5).

1. Create a free account at **brevo.com** (300 emails a day).
2. In Brevo: **Senders, domains & dedicated IPs → Domains → Add a domain** → `inklucus.com`.
   Brevo shows 3–4 DNS records. Add each one in **Afrihost → DNS management for inklucus.com**,
   then click **Verify** in Brevo (DNS can take up to a few hours).
3. In Brevo: **SMTP & API → SMTP** → note the **Login** and click **Generate a new SMTP key**.
4. On the server, open the settings file:
   ```bash
   nano /root/inklucus/.env
   ```
   Find the `SMTP_` lines (add them at the bottom if they're missing) and fill them in:
   ```
   SMTP_HOST=smtp-relay.brevo.com
   SMTP_PORT=587
   SMTP_USER=the-login-brevo-shows
   SMTP_PASS=the-smtp-key-you-generated
   MAIL_FROM="InkLucus <no-reply@inklucus.com>"
   ```
   Save with **Ctrl+O, Enter**, close with **Ctrl+X**.

### A5. Rebuild and start

```bash
cd /root/inklucus
bash scripts/update-server.sh
```

The script:

1. **Checks your settings.** If it prints a yellow `!` line and stops, fix what it says with
   `nano /root/inklucus/.env` and run the script again.
2. **Rebuilds the app** (5–10 minutes). The database is updated automatically, including the new
   genres and languages tables, and a small `cron` service starts that runs the daily jobs
   (expiring gift cards, deleting blocked accounts after their grace period, forfeiting old level-2
   balances, recalculating royalties).
3. **Shows the accounts that exist and asks for your admin email.** See Part B1.
4. **Asks for the author email for the four books.** See Part B4.
5. **Checks https://inklucus.com answers.** You should see a green `✓ https://inklucus.com answers (HTTP 200)`.

If something goes wrong, the most useful command is:

```bash
cd /root/inklucus && docker compose logs --tail 60 app
```

---

## Part B: Create the accounts

### Account types at a glance

| Account | Who | How it is created |
|---|---|---|
| **Admin** | You (and a trusted partner) | Server script (B1), or by another admin (B3) |
| **Moderator** | Community helpers: handle reports, restrict/block, home page, events, genres, languages. No money, no editing, can't touch admins | By an admin (B3) |
| **Editor** | Reviews submissions, publishes books, manages authors | By an admin (B3) |
| **Accounting** | Royalties, reserves, wallet corrections | By an admin (B3) |
| **Author** | Writers | Automatically when an editor accepts their first submission (B4) |
| **Reader** | Everyone else | They sign up themselves at inklucus.com/register |

### B1. Your admin account

When the script reaches **3/5 Accounts** it asks:

```
Your admin email (press Enter to skip):
```

Type your email, press Enter, type your name, then choose a password (nothing appears on screen as
you type; that is normal). Use at least 10 characters.

If you already have an admin account and only forgot the password, run instead:

```bash
cd /root/inklucus && docker compose exec app node scripts/users.cjs set-password --email you@example.com
```

To see every account that exists:

```bash
cd /root/inklucus && docker compose exec app node scripts/users.cjs list
```

### B2. Log in

Go to **https://inklucus.com/login** and log in with the admin email and password. The menu at the
top right (your initials) now shows **Admin**, **Editor desk** and **Accounting**.

### B3. Staff accounts (editors, accounting, moderators, other admins)

1. **Admin → Accounts → Create a staff account.**
2. Enter their name and email, choose the **Account type** (Editor, Accounting, Moderator or Admin),
   and type a **temporary password** (at least 10 characters).
3. Send them the email and temporary password privately (WhatsApp/phone, not a public group).
4. They log in and change it straight away in **Settings → Change password**.

Editors should also fill in **Settings → Profile**: contact email/phone (shown to their authors) and
the genres and languages they edit.

To move an editor's authors to someone else later: **Editor desk → My authors → Move author to editor** (or **Move pen name**), or
**Admin → Accounts → Hand over an editor's work**.

### B4. Authors

**The four books already in the system (Anotida Mandemwa).** When the script reaches
**4/5 Importing books**, type the email the author will log in with. The script creates the author
account, the pen name and the books (your admin account becomes their editor). Then give the author
a password:

```bash
cd /root/inklucus && docker compose exec app node scripts/users.cjs set-password --email author@example.com
```

**New authors** never need you to create an account:

1. They sign up at **inklucus.com/register** like any reader.
2. They open **Become an author** (link in the footer and on the home page), fill in their personal
   details, the book and the first chapters, and submit.
3. An editor opens **Editor desk → Submission pool → Start reviewing**, reads it, and chooses
   **Accept**. The account becomes an author account automatically.
4. The author then fills in **Author → Bank details** (locked once submitted; the editor approves
   them under **Editor desk → My authors**) and **Author → About the author** for each pen name.

### B5. When someone can't log in

- **Forgot password, email is set up (A4):** they click **Forgot your password?** on the login page.
- **Email not set up yet, or the email doesn't arrive:** **Admin → Accounts →** search their email →
  open them → **Create reset link**. Send them the link (it works once, for 24 hours).
- **Locked out after many wrong passwords:** wait 15 minutes, or reset as above.

### B6. First settings after logging in

- **Admin → Genres** and **Admin → Languages:** add any you need (e.g. code `zu`, name `isiZulu`).
- **Accounting → Author royalties:** set the **costs %** deducted before royalties.
- **Admin → Homepage:** approve Editor's Picks and choose the 3 **Splash** books shown at the top.
- **Admin → Event features:** create a holiday shelf when you want one (hidden otherwise).
- **Admin → Community links:** your WhatsApp, Facebook etc.

---

## Part C: The mobile apps (recommended way)

The apps are already in the code (`mobile/` folder). They show https://inklucus.com inside a real app
with your icon, splash screen and the phone's own read-aloud voices. Because they load the live site,
every update you deploy with Part A reaches the apps immediately.

Inside the apps, buying, top-ups and gift cards are hidden. Apple and Google require in-app sales of
digital books to go through their billing (15–30% fee), so the apps work as "reader apps": people buy
on the website and read, listen and watch in the app.

### C1. Unblock GitHub (needed to build the Android app)

GitHub is refusing to run builds on your account because of a **billing issue**. Go to
**github.com → your profile picture → Settings → Billing and plans**, fix the payment method or
spending limit, and check the warning is gone.

### C2. Try the Android app on your phone (free)

1. On GitHub open the repository → **Actions → Android app → Run workflow → Run workflow**.
2. Wait about 10 minutes for the green tick, open the run, and download **inklucus-debug-apk** under
   **Artifacts**.
3. Send the zip to your Android phone, unzip it, open `app-debug.apk` and allow
   "Install unknown apps" when asked.
4. Log in and check: reading, read-aloud on a long chapter, the menus, and that buying is hidden.

### C3. Publish on Google Play (US$25 once)

Follow **mobile/README.md → Publish on Google Play**. In short:

1. Create a Play Console developer account. Personal accounts must run a closed test with
   12 testers for 14 days before going public; an organisation account (needs a free D-U-N-S number)
   skips that.
2. Create the upload key once and save it somewhere safe, then add its four values as GitHub
   secrets.
3. Run the **Android app** workflow again; it now also produces **inklucus-release-aab**.
4. In Play Console, create the app, fill in the store listing, content rating and data safety
   forms, and upload the `.aab`.

### C4. Publish on the App Store (US$99 a year)

Follow **mobile/README.md → Publish on the App Store**. You need a Mac with Xcode, or a cloud Mac
service such as Codemagic. In the review notes, give Apple a demo reader login that already owns a
book, and explain that books are bought on the website.

---

## Quick reference

```bash
cd /root/inklucus && git pull && bash scripts/update-server.sh               # update to the latest version
cd /root/inklucus && docker compose exec app node scripts/users.cjs list     # list accounts
cd /root/inklucus && docker compose exec app node scripts/users.cjs set-password --email x@y.com
cd /root/inklucus && docker compose logs --tail 60 app                       # app errors
cd /root/inklucus && docker compose logs cron                                # daily jobs
```
