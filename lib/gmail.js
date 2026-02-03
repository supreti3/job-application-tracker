// Gmail API integration
class GmailAPI {
  // ---- CONFIG ----
  // STRICT: only application confirmations + rejections
  static QUERY =
    `newer_than:365d (
      ("thank you for applying" OR "thank you for your application" OR "thanks for applying" OR
       "we received your application" OR "application received")
      OR
      ("moved forward with other candidates" OR "moving forward with other candidates" OR
       "we have decided to move forward with other candidates" OR
       "we decided to move forward with other candidates" OR
       unfortunately OR "we regret" OR "not selected")
    )
    -unsubscribe -newsletter -receipt -order -invoice -statement -promotion -discount`;

  static MAX_LIST_RESULTS = 500;
  static MAX_FETCH_DETAILS = 200;
  static CONCURRENCY = 10;
  static RETRIES = 4;

  // ---- AUTH ----
  static async getAccessToken() {
    return new Promise((resolve, reject) => {
      chrome.identity.getAuthToken({ interactive: true }, (token) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(token);
        }
      });
    });
  }

  static async revokeToken() {
    return new Promise((resolve) => {
      chrome.identity.getAuthToken({ interactive: false }, (token) => {
        if (token) {
          chrome.identity.removeCachedAuthToken({ token }, () => resolve());
        } else {
          resolve();
        }
      });
    });
  }

  // ---- STRICT MATCHER ----
  static matchesStrict(subject, snippet) {
    const text = `${subject || ""} ${snippet || ""}`.toLowerCase();

    const appliedPhrases = [
      "thank you for applying",
      "thank you for your application",
      "thanks for applying",
      "we received your application",
      "application received"
    ];

    const rejectedPhrases = [
      "moved forward with other candidates",
      "moving forward with other candidates",
      "we have decided to move forward with other candidates",
      "we decided to move forward with other candidates",
      "unfortunately",
      "we regret",
      "not selected"
    ];

    const isApplied = appliedPhrases.some(p => text.includes(p));
    const isRejected = rejectedPhrases.some(p => text.includes(p));

    return { isApplied, isRejected, ok: isApplied || isRejected };
  }

  // ---- FETCH HELPERS ----
  static async fetchWithRetry(url, accessToken, tries = GmailAPI.RETRIES) {
    let lastErr;

    for (let attempt = 0; attempt < tries; attempt++) {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });

      if (res.ok) return res;

      if ([429, 500, 502, 503, 504].includes(res.status)) {
        await new Promise(r => setTimeout(r, 500 * Math.pow(2, attempt)));
        continue;
      }

      const body = await res.text().catch(() => "");
      lastErr = new Error(`Gmail fetch failed ${res.status}: ${body}`);
      break;
    }

    throw lastErr || new Error("Gmail fetch failed after retries");
  }

  static async fetchDetailsWithConcurrency(ids, accessToken, limit = GmailAPI.CONCURRENCY) {
    const results = new Array(ids.length);
    let index = 0;

    const worker = async () => {
      while (true) {
        const i = index++;
        if (i >= ids.length) return;
        results[i] = await GmailAPI.fetchMessageDetails(ids[i], accessToken);
      }
    };

    await Promise.all(Array.from({ length: limit }, worker));
    return results.filter(Boolean);
  }

  // ---- LIST + DETAILS ----
  static async fetchMessages(accessToken) {
    const url =
      `https://www.googleapis.com/gmail/v1/users/me/messages` +
      `?q=${encodeURIComponent(GmailAPI.QUERY)}` +
      `&maxResults=${GmailAPI.MAX_LIST_RESULTS}`;

    const response = await GmailAPI.fetchWithRetry(url, accessToken);
    const data = await response.json();
    const messages = data.messages || [];

    const ids = messages.slice(0, GmailAPI.MAX_FETCH_DETAILS).map(m => m.id);
    return GmailAPI.fetchDetailsWithConcurrency(ids, accessToken);
  }

  static async fetchMessageDetails(messageId, accessToken) {
    const url =
      `https://www.googleapis.com/gmail/v1/users/me/messages/${messageId}` +
      `?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`;

    try {
      const response = await GmailAPI.fetchWithRetry(url, accessToken);
      const data = await response.json();

      const headers = data.payload?.headers || [];
      const getHeader = (name) =>
        headers.find(h => h.name?.toLowerCase() === name.toLowerCase())?.value || "";

      const dateStr = getHeader("Date");
      const d = new Date(dateStr);
      const isoDate = !isNaN(d.getTime()) ? d.toISOString() : new Date().toISOString();

      return {
        subject: getHeader("Subject"),
        from: getHeader("From"),
        date: isoDate,
        snippet: data.snippet || "",
        id: messageId,
        threadId: data.threadId || ""
      };
    } catch (err) {
      console.error(`[Gmail] Failed to fetch message ${messageId}`, err);
      return null;
    }
  }

  // ---- MAIN SYNC ----
  static async sync() {
    try {
      const accessToken = await GmailAPI.getAccessToken();
      const messages = await GmailAPI.fetchMessages(accessToken);

      const jobs = [];

      for (const msg of messages) {
        if (!msg.subject || !msg.from) continue;

        const strict = GmailAPI.matchesStrict(msg.subject, msg.snippet);
        if (!strict.ok) continue;

        const job = EmailClassifier.createJobFromEmail(
          msg.subject,
          msg.snippet,
          msg.from,
          msg.date,
          "Gmail"
        );

        // ✅ Save email metadata
        job.emailSubject = msg.subject;
        job.emailPreview = (msg.snippet || "").split(/\r?\n/)[0];
        job.emailThreadId = msg.threadId || "";
        job.emailMessageId = msg.id || "";

        // ✅ Force correct status
        if (strict.isApplied) job.status = "Applied";
        if (strict.isRejected) job.status = "Rejected";

        if (job.status === "Applied" || job.status === "Rejected") {
          jobs.push(job);
        }
      }

      for (const job of jobs) {
        await StorageManager.addOrUpdateJob(job);
      }

      return { success: true, count: jobs.length };
    } catch (error) {
      console.error("[Gmail] Sync error:", error);
      throw error;
    }
  }
}

