// Background service worker for Job Application Tracker
// Config placeholders - users must paste their client IDs here
const GOOGLE_CLIENT_ID =
  "119008045470-j8190d0g8dfcmfi6c4669fk1sut82mua.apps.googleusercontent.com";
const MICROSOFT_CLIENT_ID = "PASTE_HERE";
const MICROSOFT_TENANT = "common";

// Import scripts (in Manifest V3, we need to import them)
importScripts("lib/storage.js", "lib/classifier.js", "lib/gmail.js", "lib/outlook.js");

// Store config in chrome.storage on install (do NOT store PASTE_HERE)
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(
    ["googleClientId", "microsoftClientId", "microsoftTenant"],
    (result) => {
      if (!result.googleClientId && GOOGLE_CLIENT_ID !== "PASTE_HERE") {
        chrome.storage.local.set({ googleClientId: GOOGLE_CLIENT_ID });
      }
      if (!result.microsoftClientId && MICROSOFT_CLIENT_ID !== "PASTE_HERE") {
        chrome.storage.local.set({ microsoftClientId: MICROSOFT_CLIENT_ID });
      }
      if (!result.microsoftTenant) {
        chrome.storage.local.set({ microsoftTenant: MICROSOFT_TENANT });
      }
    }
  );
});

// Handle messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log("[Background] Received message:", request.action);

  if (request.action === "connectGmail") {
    handleConnectGmail()
      .then((result) => sendResponse({ success: true, ...result }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true; // Async response
  }

  if (request.action === "connectOutlook") {
    handleConnectOutlook()
      .then((result) => sendResponse({ success: true, ...result }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === "syncGmail") {
    handleSyncGmail()
      .then((result) => sendResponse({ success: true, ...result }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === "syncOutlook") {
    handleSyncOutlook()
      .then((result) => sendResponse({ success: true, ...result }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === "syncAll") {
    handleSyncAll()
      .then((result) => sendResponse({ success: true, ...result }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === "getJobs") {
    StorageManager.getJobs()
      .then((jobs) => sendResponse({ success: true, jobs }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === "updateJob") {
    StorageManager.addOrUpdateJob(request.job)
      .then((jobs) => sendResponse({ success: true, jobs }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === "clearAll") {
    StorageManager.clearAll()
      .then(() => sendResponse({ success: true }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === "exportCSV") {
    StorageManager.exportCSV()
      .then((csv) => sendResponse({ success: true, csv }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === "saveJobs") {
    StorageManager.saveJobs(request.jobs)
      .then(() => StorageManager.getJobs())
      .then((jobs) => sendResponse({ success: true, jobs }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === "deleteJob") {
    StorageManager.getJobs()
      .then((jobs) => {
        const filtered = jobs.filter((j) => j.id !== request.jobId);
        return StorageManager.saveJobs(filtered);
      })
      .then(() => StorageManager.getJobs())
      .then((jobs) => sendResponse({ success: true, jobs }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === "checkConfig") {
    checkConfig()
      .then((config) => sendResponse({ success: true, config }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }
});

async function handleConnectGmail() {
  console.log("[Background] Connecting to Gmail...");
  try {
    await GmailAPI.getAccessToken();
    console.log("[Background] Gmail connected successfully");
    return { message: "Gmail connected successfully" };
  } catch (error) {
    console.error("[Background] Gmail connection error:", error);
    throw error;
  }
}

async function handleConnectOutlook() {
  console.log("[Background] Connecting to Outlook...");
  try {
    await OutlookAPI.getAccessToken();
    console.log("[Background] Outlook connected successfully");
    return { message: "Outlook connected successfully" };
  } catch (error) {
    console.error("[Background] Outlook connection error:", error);
    throw error;
  }
}

async function handleSyncGmail() {
  console.log("[Background] Syncing Gmail...");
  try {
    const result = await GmailAPI.sync();
    console.log(`[Background] Gmail sync complete: ${result.count} jobs processed`);
    return result;
  } catch (error) {
    console.error("[Background] Gmail sync error:", error);
    throw error;
  }
}

async function handleSyncOutlook() {
  console.log("[Background] Syncing Outlook...");
  try {
    const result = await OutlookAPI.sync();
    console.log(`[Background] Outlook sync complete: ${result.count} jobs processed`);
    return result;
  } catch (error) {
    console.error("[Background] Outlook sync error:", error);
    throw error;
  }
}

async function handleSyncAll() {
  console.log("[Background] Syncing all sources...");
  const results = { gmail: null, outlook: null };

  try {
    results.gmail = await handleSyncGmail();
  } catch (error) {
    console.error("[Background] Gmail sync failed:", error);
    results.gmail = { success: false, error: error.message };
  }

  try {
    results.outlook = await handleSyncOutlook();
  } catch (error) {
    console.error("[Background] Outlook sync failed:", error);
    results.outlook = { success: false, error: error.message };
  }

  return results;
}

// ✅ FINAL corrected config checker
async function checkConfig() {
  const result = await chrome.storage.local.get([
    "googleClientId",
    "microsoftClientId",
    "microsoftTenant",
  ]);

  const googleClientId = result.googleClientId || GOOGLE_CLIENT_ID;
  const microsoftClientId = result.microsoftClientId || MICROSOFT_CLIENT_ID;

  return {
    googleClientId,
    microsoftClientId,
    microsoftTenant: result.microsoftTenant || MICROSOFT_TENANT,
    googleConfigured: !!googleClientId && googleClientId !== "PASTE_HERE",
    microsoftConfigured: !!microsoftClientId && microsoftClientId !== "PASTE_HERE",
  };
}
