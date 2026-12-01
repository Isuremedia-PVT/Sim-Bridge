# SimBridge — Android SMS Gateway for GoHighLevel (Test & Personal Bridge)

A lightweight Node.js bridge that lets a **GoHighLevel (GHL)** sub-account send and receive real SMS messages through an **Android phone and its physical SIM card** using the open-source **SMS Gateway for Android** (`capcom6/android-sms-gateway`).

---

## How It Works

```text
Outbound:  GHL Workflow ──POST /send──▶ SimBridge Server ──▶ api.sms-gate.app ──▶ Android Phone (SIM) ──▶ Customer
Inbound:   Customer ──▶ Android Phone (SIM) ──▶ api.sms-gate.app ──POST /reply──▶ SimBridge Server ──▶ GHL Note + Tag
```

- **Outbound (`POST /send`):** GoHighLevel calls `/send?secret=...` with `Phone`, `Name`, and `Message`. SimBridge normalizes the phone number and dispatches the SMS through your phone's SIM.
- **Inbound (`POST /reply`):** When a contact replies via SMS, your phone forwards the message to `/reply`. If the sender exists in GoHighLevel, SimBridge adds the reply as a **Note** and applies the **`Android message reply`** tag. Numbers not found in GHL (and short/alphanumeric promo sender IDs) are skipped without creating contacts, notes, or tags.
- **Delivery Status (`POST /status`):** Logs `sms:sent`, `sms:delivered`, and `sms:failed` events from the phone.

---

## Prerequisites

- **PC / Server:** Node.js **18+** (`npm` included)
- **Tunnel (local testing only):** [ngrok](https://ngrok.com/) (free account)
- **Phone:** Android **8.0+** (Google Pixel or Motorola recommended for reliable background services) with an active SIM & SMS plan
- **GoHighLevel:** Sub-account with permission to create **Private Integrations** and **Workflows**

---

## Part 1: Android Phone Setup

### 1. Download the Correct APK
1. On your Android phone, open:  
   `https://github.com/capcom6/android-sms-gateway/releases`
2. Under **Assets** on the latest release, download **`app-release.apk`**.
   - Do **not** download `.aab` files (those are for Google Play Store uploads and cannot be installed directly).
   - Skip `app-insecure.apk` unless you are on a legacy device failing HTTPS/TLS checks.
   - Do **not** keep other SMS gateway apps (like TextBee) installed at the same time—they can conflict over incoming SMS broadcasts.

### 2. Install the APK (and Bypass Play Protect if Blocked)
1. Tap **`app-release.apk`** in your Downloads / Files app.
2. If Android asks, enable **Allow from this source / Install unknown apps** for Chrome or Files, then tap **Install**.
3. If you see **"Blocked by Play Protect"**:
   - **Option A (Fastest):** Tap **More details** → **Install anyway**.
   - **Option B (If "Install anyway" is not shown):**
     1. Open **Google Play Store** → tap your **Profile icon** (top-right) → **Play Protect**.
     2. Tap the **Settings gear icon** (top-right) and temporarily turn **OFF** **Scan apps with Play Protect**.
     3. Return to Downloads / Files and install **`app-release.apk`**.
     4. Turn **Scan apps with Play Protect** back **ON** afterward.
   - *(On Samsung devices with One UI 6+, if sideloading is blocked, also check **Settings → Security and privacy → Auto Blocker → Off**.)*

### 3. Grant Permissions (and Handle "Restricted Setting" on Android 13+)
1. Open the **SMS Gateway** app and grant **SMS** (send & receive) and **Notifications** permissions.
2. If the permission toggle is greyed out with **"Restricted setting"** (common for sideloaded apps on Android 13–16):
   1. Open **Phone Settings → Apps → SMS Gateway** (App info).
   2. Tap the **three dots (`⋮`)** in the top-right corner → **Allow restricted settings**.
   3. Go back to **Permissions** and enable **SMS** and **Notifications**.

### 4. Prevent Android from Killing the App in the Background
1. **Battery:** **Phone Settings → Apps → SMS Gateway → App battery usage → Unrestricted**.
2. **Background Data:** **Phone Settings → Apps → SMS Gateway → Mobile data & Wi-Fi → Background data** ON + **Unrestricted data usage** ON.
3. **Brand-specific settings (Xiaomi / Oppo / Vivo / Samsung):** Enable **Autostart** and lock **SMS Gateway** in your Recent Apps screen.
4. Keep the phone plugged into a charger on stable Wi-Fi (with mobile data as backup).

### 5. Disable RCS Chats (Required for Replies)
Android's `sms:received` webhook only triggers for standard **SMS**, not Google **RCS chats**.
1. Open **Google Messages** → **Profile icon** → **Messages settings** → **RCS chats** → turn **OFF**.
2. If your SIM number was previously registered on RCS and another phone still sends you RCS chats:
   - Open **`https://messages.google.com/disable-chat`**
   - Scroll to **"Without your previous device"**, enter your SIM phone number, and verify the 6-digit SMS OTP to unregister it immediately.
   - *(This is 100% reversible—you can turn RCS chats back ON later in Google Messages settings anytime.)*

### 6. Configure Cloud Server & Safety Limits in the App
1. Open **SMS Gateway** and switch **Cloud Server** **ON**.
2. On the **Home** tab, tap **Start Service**.
   - If a registration popup appears (*Sign Up* / *Sign In* / *By Code*), keep **Sign Up** selected and confirm to auto-generate credentials.
   - *If the service starts but Username/Password appear blank, tap **Stop Service** → **Start Service** (or check **Settings → Cloud Server → Credentials**).*
3. Note the **Username** and **Password** displayed under **Cloud Server**.
4. Open the app's **Message settings** and set a conservative rate limit (e.g., **30 messages per hour**) as a safety net.

---

## Part 2: GoHighLevel Setup (PIT Token & Location ID)

### 1. Create a Private Integration Token (PIT)
1. Log into your **GoHighLevel sub-account**.
2. Go to **Settings → Private Integrations** → **Create New Integration**.
3. Give it a name (e.g., `SimBridge SMS`) and enable these scopes:
   - **View Contacts** (`contacts.readonly`)
   - **Edit Contacts** (`contacts.write`)
4. Copy the generated token (`pit-...`). This is your **`GHL_TOKEN`**.

### 2. Get Your Location ID
1. In the same sub-account, go to **Settings → Business Profile**.
2. Copy the **Location ID**. This is your **`GHL_LOCATION_ID`**.

---

## Part 3: Backend Installation & Configuration

### 1. Install Dependencies
```powershell
cd path/to/simbridge-test
npm install
```

### 2. Create `.env`
Copy `.env.example` to `.env`:
```powershell
Copy-Item .env.example .env
```

Generate a random `TEST_SECRET`:
```powershell
node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
```

Fill in `.env`:

| Variable | Description |
| :--- | :--- |
| `SMSGATE_URL` | Keep default `https://api.sms-gate.app/3rdparty/v1` |
| `SMSGATE_USER` | Username from the phone app's **Home → Cloud Server** card |
| `SMSGATE_PASS` | Password from the phone app's **Home → Cloud Server** card |
| `SMSGATE_SIM_NUMBER` | Optional: `1` or `2` to select SIM slot on dual-SIM phones (leave blank for phone default) |
| `GHL_TOKEN` | Private Integration token (`pit-...`) from GoHighLevel |
| `GHL_LOCATION_ID` | Sub-account Location ID from GoHighLevel Business Profile |
| `TEST_SECRET` | Random hex secret used to protect `POST /send?secret=...` |
| `PORT` | Local port (default `3000`; leave unset on cloud hosts like Render/Railway) |

> **Security:** Never commit `.env` or `events.log` to Git, and never share `GHL_TOKEN`, `SMSGATE_PASS`, or `TEST_SECRET` in screenshots or chat.

---

## Part 4: Running Locally & Registering Webhooks

### 1. Start the Server & ngrok
Open two PowerShell terminals:

- **Terminal 1 (Backend):**
  ```powershell
  cd path/to/simbridge-test
  npm start
  ```
- **Terminal 2 (Tunnel):**
  ```powershell
  ngrok http 3000
  ```
  Copy the `https://....ngrok-free.dev` (or `.ngrok-free.app`) URL.

### 2. Register Webhooks on SMS Gateway
In a third terminal, run:
```powershell
cd path/to/simbridge-test
node register-webhooks.js https://YOUR-NGROK-URL
```
This registers:
- `sms:received` → `https://YOUR-NGROK-URL/reply`
- `sms:sent`, `sms:delivered`, `sms:failed` → `https://YOUR-NGROK-URL/status`

Wait **~1 minute** for the phone app to sync the webhooks.  
*(On the free ngrok plan, your URL changes every restart—re-run `register-webhooks.js` and update your GHL webhook URL whenever you restart ngrok.)*

---

## Part 5: GoHighLevel Test Workflow Setup

1. Go to **Automation → Workflows → + Create Workflow → Start from Scratch**.
2. **Trigger:** **Contact Tag** → Tag Added → **`sms-test`** (Save).
   - *(Tip: In workflow **Settings**, turn **ON** **Allow Re-entry** if you want to test the same contact repeatedly.)*
3. **Action (`+`):** **Webhook** (or **Custom Webhook**):
   - **Method:** `POST`
   - **URL:** `https://YOUR-NGROK-URL/send?secret=YOUR_TEST_SECRET`
   - **Custom Data** (or Raw JSON body):
     - `Phone` → `{{contact.phone}}`
     - `Name` → `{{contact.first_name}}` (or `{{contact.full_name}}`)
     - `Message` → `Hi {{contact.first_name}}, this is a SimBridge test`
4. **Publish** and **Save** the workflow.

### Testing End-to-End
1. Add the `sms-test` tag to a test contact in GoHighLevel.
2. Check your `npm start` terminal (and `events.log`) for `[ghl-webhook]` and `[send] Sent SMS -> +91... | status 202`.
3. Reply from that test phone back to your Android SIM number.
4. Check your terminal for `[reply] Note added` and `[reply] Tag "Android message reply" added`.
5. In GoHighLevel, open the contact:
   - **Note:** Right-hand panel → **Notes** tab
   - **Tag:** Left-hand panel → **Tags** (`Android message reply`)

---

## Part 6: API Reference & Phone Number Rules

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/` | `GET` | Health text check (`SimBridge test bridge is running`) |
| `/send?secret=...` | `POST` | Sends SMS via SMS Gateway. Accepts top-level or case-insensitive `customData` (`Phone`, `Name`, `Message`) and replaces `{name}` / `{{name}}`. |
| `/reply` | `POST` | Receives `sms:received`, deduplicates, looks up existing GHL contact, and adds Note + `"Android message reply"` tag. |
| `/status` | `POST` | Logs `sms:sent`, `sms:delivered`, and `sms:failed` events. |

### Phone Normalization (`src/phone.js`)
- Strips spaces and formatting characters while preserving each number's existing country prefix (`+1...`, `+44...`, `+91...`, etc.).
- Short codes and alphanumeric promo sender IDs (`< 8` digits after stripping, e.g., `AW-AIRTEL-P`) return `null` and skip GoHighLevel lookups.

---

## Part 7: Deploying Online for 24/7 Personal Use

1. Push `simbridge-test` to a **private** GitHub repository (`.env`, `node_modules/`, and `events.log` are ignored by `.gitignore`).
2. Deploy as a Node web service on **Render**, **Railway**, or **Fly.io** (`npm start`).
3. In the host's **Environment Variables** panel:
   - Add `SMSGATE_USER`, `SMSGATE_PASS`, `GHL_TOKEN`, `GHL_LOCATION_ID`, and a **new** `TEST_SECRET`.
   - Leave `PORT` **unset**—the platform automatically sets `process.env.PORT` and exposes your service on HTTPS (`443`).
4. Update your GHL Workflow webhook URL to `https://your-live-domain.com/send?secret=NEW_TEST_SECRET`.
5. Run `node register-webhooks.js https://your-live-domain.com` **once**.

*(Before relying on this in production for paying clients, implement full Phase 2 controls: self-hosted `capcom6/sms-gateway` in private mode, BullMQ/Redis rate limits & quiet hours, Postgres + `STOP` opt-out blocking, GHL Marketplace OAuth Conversation Provider, and webhook signature verification.)*

---

## Troubleshooting

| Symptom | Cause & Fix |
| :--- | :--- |
| `400 {"error":"phone and message required"}` | Check `Phone` and `Message` keys in GHL webhook, or ensure the phone has at least 8 digits. |
| `failed to parse phone number` | Ensure numbers are sent in E.164 format with their country code (e.g. `+1...`, `+91...`). |
| Message stays `Pending` on `api.sms-gate.app` | Phone went to sleep or lost Wi-Fi. Set Battery to **Unrestricted**, Unrestricted Data ON, keep plugged in, and restart Cloud Server in the app. |
| Outbound works, but replies don't trigger `/reply` | **RCS chats** are still active on the sender's thread or your SIM. Turn off RCS in Google Messages and deregister via `messages.google.com/disable-chat`. |
| GHL note works, but `"Android message reply"` tag wasn't added | Restart `npm start` (`Ctrl + C`, then `npm start`) so code changes load, and verify your PIT token includes **Edit Contacts**. |
| PowerShell `curl` errors on JSON | Use `curl.exe` or PowerShell's `Invoke-RestMethod -Method Post -ContentType "application/json" -Body '...'`. |

