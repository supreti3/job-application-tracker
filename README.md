# Job Application Tracker

A Chrome/Edge extension that automatically tracks job applications by reading emails from Gmail and Outlook, classifying them into statuses (Applied, Interview, Rejected, Offer, Ghosted), and displaying them in a convenient dashboard.

## Features

- **Automatic Email Classification**: Intelligently classifies job-related emails into statuses based on keywords
- **Dual Email Support**: Syncs with both Gmail and Outlook
- **Smart Deduplication**: Automatically merges duplicate applications by company and role
- **Ghosted Detection**: Automatically marks applications as "Ghosted" if no updates for 30+ days
- **Manual Editing**: Update status and add notes for any application
- **Filtering & Search**: Filter by status and search by company or role
- **CSV Export**: Export all your applications to CSV
- **Privacy-First**: Only stores email metadata locally, never full email bodies

## Setup Instructions

### Step 1: Load the Extension

1. Open Chrome or Edge browser
2. Navigate to `chrome://extensions/` (Chrome) or `edge://extensions/` (Edge)
3. Enable "Developer mode" (toggle in top-right)
4. Click "Load unpacked"
5. Select the folder containing this extension
6. Note your Extension ID (shown on the extension card, e.g., `abcdefghijklmnopqrstuvwxyz123456`)

### Step 2: Configure Google OAuth (Gmail)

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable the **Gmail API**:
   - Go to "APIs & Services" > "Library"
   - Search for "Gmail API"
   - Click "Enable"
4. Configure OAuth consent screen:
   - Go to "APIs & Services" > "OAuth consent screen"
   - Choose "External" (unless you have a Google Workspace)
   - Fill in required fields (App name, User support email, Developer contact)
   - Add scopes: `https://www.googleapis.com/auth/gmail.readonly`
   - Add test users (your email) if in testing mode
5. Create OAuth 2.0 credentials:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "OAuth client ID"
   - Choose "Chrome App" as application type
   - Enter your Extension ID (from Step 1) in the "Application ID" field
   - Click "Create"
   - Copy the **Client ID**
6. Update the extension:
   - Open `background.js`
   - Find `const GOOGLE_CLIENT_ID = "PASTE_HERE";`
   - Replace `PASTE_HERE` with your Client ID
   - Also update `manifest.json`:
     - Find the `"oauth2"` section
     - Replace `"client_id": "PASTE_HERE"` with your Client ID

### Step 3: Configure Microsoft OAuth (Outlook)

1. Go to [Azure Portal](https://portal.azure.com/)
2. Navigate to "Azure Active Directory" > "App registrations"
3. Click "New registration"
4. Fill in:
   - **Name**: Job Application Tracker (or any name)
   - **Supported account types**: "Accounts in any organizational directory and personal Microsoft accounts"
   - **Redirect URI**: 
     - Platform: "Public client/native (mobile & desktop)"
     - URI: `https://<YOUR_EXTENSION_ID>.chromiumapp.org/`
     - Replace `<YOUR_EXTENSION_ID>` with your Extension ID from Step 1
5. Click "Register"
6. Copy the **Application (client) ID**
7. Configure API permissions:
   - Go to "API permissions"
   - Click "Add a permission"
   - Select "Microsoft Graph" > "Delegated permissions"
   - Add: `Mail.Read` and `User.Read`
   - Click "Add permissions"
   - Click "Grant admin consent" (if you have admin rights)
8. Update the extension:
   - Open `background.js`
   - Find `const MICROSOFT_CLIENT_ID = "PASTE_HERE";`
   - Replace `PASTE_HERE` with your Application (client) ID
   - Optionally update `MICROSOFT_TENANT` if using a specific tenant (default: "common")

### Step 4: Add Extension Icons (Optional)

The extension expects icon files. You can create simple placeholder icons or use any 16x16, 48x48, and 128x128 PNG images:

- `icon16.png` (16x16 pixels)
- `icon48.png` (48x48 pixels)
- `icon128.png` (128x128 pixels)

Place them in the extension root directory. If icons are missing, the extension will still work but may show a default icon.

### Step 5: Use the Extension

1. Reload the extension in `chrome://extensions/` (click the reload icon)
2. Click the extension icon in your browser toolbar
3. Click "Connect Gmail" or "Connect Outlook" to authenticate
4. Click "Sync" to fetch and classify emails
5. View your applications in the table
6. Use filters and search to find specific applications
7. Manually edit status or add notes as needed
8. Export to CSV when needed

## How It Works

### Classification Logic

The extension classifies emails using keyword-based rules with priority:

1. **Offer**: Keywords like "offer", "congratulations", "we are pleased"
2. **Interview**: Keywords like "interview", "scheduling", "phone screen", "availability"
3. **Rejected**: Keywords like "unfortunately", "regret", "not moving forward"
4. **Applied**: Keywords like "application", "thank you for applying", "received your application"
5. **Ghosted**: Automatically applied to "Applied" status jobs with no updates for 30+ days

### Data Extraction

- **Company**: Extracted from sender email domain or email subject patterns
- **Role**: Extracted from subject patterns like "Application for [Role]", "[Role] position"

### Storage

All data is stored locally using `chrome.storage.local`. Only email metadata is stored:
- Subject
- Sender
- Date
- Snippet/preview
- No full email bodies are stored

### Privacy

- All data stays on your device
- Only metadata is stored (no email content)
- OAuth tokens are managed by Chrome's identity API
- No data is sent to external servers (except for API calls to Gmail/Outlook)

## Troubleshooting

### "Configuration Required" Warning

If you see this warning, make sure you've:
1. Updated `GOOGLE_CLIENT_ID` in `background.js` (for Gmail)
2. Updated `MICROSOFT_CLIENT_ID` in `background.js` (for Outlook)
3. Reloaded the extension after making changes

### OAuth Errors

- **Gmail**: Ensure your Extension ID matches the one in Google Cloud Console
- **Outlook**: Ensure the redirect URI in Azure exactly matches: `https://<EXTENSION_ID>.chromiumapp.org/`
- Check that APIs are enabled (Gmail API, Microsoft Graph)
- Verify OAuth scopes are correctly configured

### No Emails Found

- The extension searches for emails from the last 365 days
- It looks for keywords: "application", "interview", "unfortunately", "thank you for applying", "we regret"
- Try syncing again or check your email filters

### Extension Not Loading

- Ensure all files are in the correct directory structure
- Check browser console for errors (right-click extension icon > "Inspect popup")
- Verify `manifest.json` is valid JSON

## File Structure

```
Tracker extension/
├── manifest.json          # Extension manifest
├── background.js          # Service worker (OAuth, sync logic)
├── popup.html            # Popup UI
├── popup.js              # Popup logic
├── styles.css            # Styling
├── lib/
│   ├── storage.js        # Storage management
│   ├── classifier.js     # Email classification
│   ├── gmail.js          # Gmail API integration
│   └── outlook.js        # Microsoft Graph integration
├── icon16.png            # Extension icon (16x16)
├── icon48.png            # Extension icon (48x48)
├── icon128.png           # Extension icon (128x128)
└── README.md             # This file
```

## Development

This extension uses:
- **Manifest V3** (Chrome/Edge extension format)
- **Plain JavaScript** (no frameworks)
- **Chrome Extension APIs**: `chrome.storage`, `chrome.identity`
- **Native Fetch API** for HTTP requests

No build tools required - just edit the files and reload the extension.

## License

This project is provided as-is for personal use.
