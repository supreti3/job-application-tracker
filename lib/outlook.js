// Microsoft Graph API integration
class OutlookAPI {
  static async getAccessToken() {
    const clientId = await this.getClientId();
    if (!clientId || clientId === 'PASTE_HERE') {
      throw new Error('Microsoft Client ID not configured');
    }

    const tenant = await this.getTenant();
    const redirectUrl = chrome.identity.getRedirectURL();
    const authUrl = `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize?` +
      `client_id=${clientId}&` +
      `response_type=token&` +
      `redirect_uri=${encodeURIComponent(redirectUrl)}&` +
      `scope=${encodeURIComponent('https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/User.Read')}&` +
      `response_mode=fragment`;

    return new Promise((resolve, reject) => {
      chrome.identity.launchWebAuthFlow({
        url: authUrl,
        interactive: true
      }, (responseUrl) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }

        if (!responseUrl) {
          reject(new Error('No response URL received'));
          return;
        }

        // Extract access token from URL fragment
        const url = new URL(responseUrl);
        const fragment = url.hash.substring(1);
        const params = new URLSearchParams(fragment);
        const accessToken = params.get('access_token');
        const error = params.get('error');

        if (error) {
          reject(new Error(params.get('error_description') || error));
        } else if (accessToken) {
          resolve(accessToken);
        } else {
          reject(new Error('No access token in response'));
        }
      });
    });
  }

  static async getClientId() {
    return new Promise((resolve) => {
      chrome.storage.local.get(['microsoftClientId'], (result) => {
        resolve(result.microsoftClientId || 'PASTE_HERE');
      });
    });
  }

  static async getTenant() {
    return new Promise((resolve) => {
      chrome.storage.local.get(['microsoftTenant'], (result) => {
        resolve(result.microsoftTenant || 'common');
      });
    });
  }

  static async fetchMessages(accessToken) {
    const allMessages = [];
    let nextLink = `https://graph.microsoft.com/v1.0/me/messages?$top=50&$select=subject,receivedDateTime,from,bodyPreview&$filter=receivedDateTime ge ${new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString()}`;
    let pageCount = 0;
    const maxPages = 4; // Limit to 200 messages

    try {
      while (nextLink && pageCount < maxPages) {
        const response = await fetch(nextLink, {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error?.message || 'Failed to fetch messages');
        }

        const data = await response.json();
        const messages = data.value || [];
        
        // Filter for job-related emails
        const jobMessages = messages.filter(msg => {
          const text = `${msg.subject || ''} ${msg.bodyPreview || ''}`.toLowerCase();
          return text.includes('application') || 
                 text.includes('interview') || 
                 text.includes('unfortunately') || 
                 text.includes('thank you for applying') || 
                 text.includes('we regret') ||
                 text.includes('offer') ||
                 text.includes('position') ||
                 text.includes('role');
        });

        allMessages.push(...jobMessages);
        console.log(`[Outlook] Fetched page ${pageCount + 1}, found ${jobMessages.length} job-related messages`);

        nextLink = data['@odata.nextLink'];
        pageCount++;
      }

      return allMessages.map(msg => {
        // Extract sender - prefer email address, fallback to name
        let from = '';
        if (msg.from?.emailAddress) {
          from = msg.from.emailAddress.address || msg.from.emailAddress.name || '';
        }
        
        // Ensure date is in ISO format
        let date = msg.receivedDateTime || '';
        if (date && !date.includes('T')) {
          // If date is not in ISO format, try to parse it
          try {
            date = new Date(date).toISOString();
          } catch (e) {
            date = new Date().toISOString();
          }
        } else if (!date) {
          date = new Date().toISOString();
        }

        return {
          subject: msg.subject || '',
          from: from,
          date: date,
          snippet: msg.bodyPreview || '',
          id: msg.id
        };
      });
    } catch (error) {
      console.error('[Outlook] Error fetching messages:', error);
      throw error;
    }
  }

  static async sync() {
    try {
      const accessToken = await this.getAccessToken();
      const messages = await this.fetchMessages(accessToken);
      
      const jobs = [];
      for (const msg of messages) {
        if (msg.subject && msg.from) {
          const job = EmailClassifier.createJobFromEmail(
            msg.subject,
            msg.snippet,
            msg.from,
            msg.date,
            'Outlook'
          );
          jobs.push(job);
        }
      }

      // Save jobs
      for (const job of jobs) {
        await StorageManager.addOrUpdateJob(job);
      }

      // Update ghosted status
      await StorageManager.updateGhostedStatus();

      return { success: true, count: jobs.length };
    } catch (error) {
      console.error('[Outlook] Sync error:', error);
      throw error;
    }
  }
}
