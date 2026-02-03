// popup.js (FINAL)

// Popup UI logic
let allJobs = [];
let filteredJobs = [];

// DOM elements
const connectGmailBtn = document.getElementById('connectGmailBtn');
const connectOutlookBtn = document.getElementById('connectOutlookBtn');
const syncBtn = document.getElementById('syncBtn');
const exportBtn = document.getElementById('exportBtn');
const clearBtn = document.getElementById('clearBtn');
const statusFilter = document.getElementById('statusFilter');
const searchBox = document.getElementById('searchBox');
const jobsTableBody = document.getElementById('jobsTableBody');
const jobCount = document.getElementById('jobCount');
const syncStatus = document.getElementById('syncStatus');
const configWarning = document.getElementById('configWarning');
const configWarningText = document.getElementById('configWarningText');

console.log("popup.js loaded ✅");

// ✅ Prevent popup from freezing if background doesn't respond
function sendMessageWithTimeout(message, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      resolve({ success: false, error: `Timeout waiting for background (${message.action})` });
    }, timeoutMs);

    chrome.runtime.sendMessage(message, (resp) => {
      clearTimeout(timer);
      resolve(resp || { success: false, error: chrome.runtime.lastError?.message || "No response" });
    });
  });
}

// ✅ Initialize (DO NOT await long calls before attaching buttons)
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();   // ✅ buttons always work

  checkConfig();           // load in background
  loadJobs();              // load in background
});

function setupEventListeners() {
  if (connectGmailBtn) connectGmailBtn.addEventListener('click', handleConnectGmail);
  if (connectOutlookBtn) connectOutlookBtn.addEventListener('click', handleConnectOutlook);
  if (syncBtn) syncBtn.addEventListener('click', handleSync);
  if (exportBtn) exportBtn.addEventListener('click', handleExport);
  if (clearBtn) clearBtn.addEventListener('click', handleClear);
  if (statusFilter) statusFilter.addEventListener('change', applyFilters);
  if (searchBox) searchBox.addEventListener('input', applyFilters);
}

async function checkConfig() {
  try {
    const response = await sendMessageWithTimeout({ action: 'checkConfig' }, 8000);
    if (!response?.success) {
      console.warn('checkConfig failed:', response?.error);
      return;
    }

    const config = response.config || {};
    const warnings = [];

    if (!config.googleConfigured) warnings.push('Google Client ID not configured. Gmail features will not work.');
    if (!config.microsoftConfigured) warnings.push('Microsoft Client ID not configured. Outlook features will not work.');

    if (warnings.length > 0) {
      configWarningText.textContent = warnings.join(' ');
      configWarning.style.display = 'block';
    } else {
      configWarning.style.display = 'none';
    }
  } catch (error) {
    console.error('Error checking config:', error);
  }
}

async function loadJobs() {
  try {
    const response = await sendMessageWithTimeout({ action: 'getJobs' }, 8000);
    if (!response?.success) {
      console.warn('getJobs failed:', response?.error);
      showSyncStatus(response?.error || 'Failed to load jobs', true);
      return;
    }

    allJobs = response.jobs || [];
    applyFilters();
  } catch (error) {
    console.error('Error loading jobs:', error);
    showSyncStatus('Error loading jobs', true);
  }
}

function applyFilters() {
  const statusValue = (statusFilter?.value || 'all');
  const searchValue = (searchBox?.value || '').toLowerCase().trim();

  filteredJobs = allJobs.filter(job => {
    if (!job) return false;

    // Status filter
    if (statusValue !== 'all' && job.status !== statusValue) return false;

    // Search filter (Company/Role/Subject/Preview)
    if (searchValue) {
      const company = (job.company || '').toLowerCase();
      const role = (job.role || '').toLowerCase();
      const subject = (job.emailSubject || job.subject || '').toLowerCase();
      const preview = (job.emailPreview || job.snippet || '').toLowerCase();

      if (
        !company.includes(searchValue) &&
        !role.includes(searchValue) &&
        !subject.includes(searchValue) &&
        !preview.includes(searchValue)
      ) return false;
    }

    return true;
  });

  // ✅ Sort MOST RECENT → OLDEST
  filteredJobs.sort((a, b) => {
    const dateA = new Date(a.lastUpdated || a.date || 0).getTime();
    const dateB = new Date(b.lastUpdated || b.date || 0).getTime();
    return dateB - dateA;
  });

  renderTable();
  updateJobCount();
}

function renderTable() {
  if (!jobsTableBody) return;

  if (filteredJobs.length === 0) {
    jobsTableBody.innerHTML = `
      <tr>
        <td colspan="9" class="empty-state">No jobs found. Click "Sync" to fetch emails.</td>
      </tr>
    `;
    return;
  }

  jobsTableBody.innerHTML = filteredJobs.map(job => {
    const date = job.lastUpdated
      ? formatDate(job.lastUpdated)
      : (job.date ? formatDate(job.date) : 'N/A');

    const subject = job.emailSubject || job.subject || '';
    const previewRaw = job.emailPreview || job.snippet || '';
    const previewFirstLine = String(previewRaw).split(/\r?\n/)[0].slice(0, 140);

    return `
      <tr data-job-id="${escapeHtml(job.id)}">
        <td class="company-cell">${escapeHtml(job.company || 'Unknown')}</td>
        <td class="role-cell">${escapeHtml(job.role || 'Unknown')}</td>

        <td>
          <select class="status-select ${escapeHtml(job.status || '')}"
                  onchange="updateJobStatus('${escapeHtml(job.id)}', this.value)">
            <option value="Applied" ${job.status === 'Applied' ? 'selected' : ''}>Applied</option>
            <option value="Interview" ${job.status === 'Interview' ? 'selected' : ''}>Interview</option>
            <option value="Rejected" ${job.status === 'Rejected' ? 'selected' : ''}>Rejected</option>
            <option value="Offer" ${job.status === 'Offer' ? 'selected' : ''}>Offer</option>
            <option value="Ghosted" ${job.status === 'Ghosted' ? 'selected' : ''}>Ghosted</option>
          </select>
        </td>

        <td class="date-cell">${escapeHtml(date)}</td>
        <td class="source-cell">${escapeHtml(job.source || 'Unknown')}</td>

        <td class="subject-cell" title="${escapeHtml(subject)}">${escapeHtml(subject)}</td>
        <td class="preview-cell" title="${escapeHtml(previewFirstLine)}">${escapeHtml(previewFirstLine)}</td>

        <td>
          <input type="text" class="notes-input"
                 value="${escapeHtml(job.notes || '')}"
                 placeholder="Add notes..."
                 onchange="updateJobNotes('${escapeHtml(job.id)}', this.value)">
        </td>

        <td class="actions-cell">
          <button class="btn-small" onclick="openEmail('${escapeHtml(job.id)}')">Open</button>
          <button class="btn-small" onclick="deleteJob('${escapeHtml(job.id)}')">Delete</button>
        </td>
      </tr>
    `;
  }).join('');
}

function openEmail(jobId) {
  const job = allJobs.find(j => j.id === jobId);
  if (!job) return;

  if (job.source === "Gmail") {
    // Support multiple key names
    const threadId = job.emailThreadId || job.threadId || "";
    const messageId = job.emailMessageId || job.emailId || job.id || "";

    const url = threadId
      ? `https://mail.google.com/mail/u/0/#all/${threadId}`
      : (messageId ? `https://mail.google.com/mail/u/0/#all/${messageId}` : "");

    if (!url) {
      showSyncStatus("Missing Gmail IDs. Clear + Sync again.", true);
      setTimeout(() => showSyncStatus("", false), 2500);
      return;
    }

    chrome.tabs.create({ url });
    return;
  }

  showSyncStatus("Open works only for Gmail right now.", true);
  setTimeout(() => showSyncStatus("", false), 2500);
}

function formatDate(dateString) {
  if (!dateString) return 'N/A';
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = Math.abs(now - date);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
    return date.toLocaleDateString();
  } catch (e) {
    return dateString;
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

function updateJobCount() {
  if (!jobCount) return;
  const total = allJobs.length;
  const filtered = filteredJobs.length;
  jobCount.textContent =
    (total === filtered)
      ? `${total} job${total !== 1 ? 's' : ''}`
      : `${filtered} of ${total} job${total !== 1 ? 's' : ''}`;
}

async function handleConnectGmail() {
  connectGmailBtn.disabled = true;
  connectGmailBtn.textContent = 'Connecting...';
  showSyncStatus('Connecting to Gmail...', false);

  try {
    const response = await sendMessageWithTimeout({ action: 'connectGmail' }, 15000);
    if (response.success) showSyncStatus('Gmail connected!', false);
    else showSyncStatus(response.error || 'Connection failed', true);
  } catch (error) {
    showSyncStatus('Error: ' + error.message, true);
  } finally {
    connectGmailBtn.disabled = false;
    connectGmailBtn.textContent = 'Connect Gmail';
  }
}

async function handleConnectOutlook() {
  connectOutlookBtn.disabled = true;
  connectOutlookBtn.textContent = 'Connecting...';
  showSyncStatus('Connecting to Outlook...', false);

  try {
    const response = await sendMessageWithTimeout({ action: 'connectOutlook' }, 15000);
    if (response.success) showSyncStatus('Outlook connected!', false);
    else showSyncStatus(response.error || 'Connection failed', true);
  } catch (error) {
    showSyncStatus('Error: ' + error.message, true);
  } finally {
    connectOutlookBtn.disabled = false;
    connectOutlookBtn.textContent = 'Connect Outlook';
  }
}

async function handleSync() {
  syncBtn.disabled = true;
  syncBtn.textContent = 'Syncing...';
  showSyncStatus('Syncing emails...', false);

  try {
    const response = await sendMessageWithTimeout({ action: 'syncAll' }, 30000);

    if (response.success) {
      const parts = [];
      if (response.gmail?.success) parts.push(`Gmail: ${response.gmail.count || 0} jobs`);
      if (response.outlook?.success) parts.push(`Outlook: ${response.outlook.count || 0} jobs`);

      showSyncStatus(`Sync complete! ${parts.length ? parts.join(', ') : 'No new jobs found.'}`, false);
      await loadJobs();
    } else {
      showSyncStatus(response.error || 'Sync failed', true);
    }
  } catch (error) {
    showSyncStatus('Error: ' + error.message, true);
  } finally {
    syncBtn.disabled = false;
    syncBtn.textContent = 'Sync';
  }
}

async function handleExport() {
  try {
    const response = await sendMessageWithTimeout({ action: 'exportCSV' }, 15000);
    if (response.success && response.csv) {
      const blob = new Blob([response.csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `job-applications-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showSyncStatus('CSV exported!', false);
    } else {
      showSyncStatus(response.error || 'No data to export', true);
    }
  } catch (error) {
    showSyncStatus('Export error: ' + error.message, true);
  }
}

async function handleClear() {
  if (!confirm('Are you sure you want to clear all job data? This cannot be undone.')) return;

  clearBtn.disabled = true;
  try {
    const response = await sendMessageWithTimeout({ action: 'clearAll' }, 15000);
    if (response.success) {
      allJobs = [];
      applyFilters();
      showSyncStatus('All data cleared', false);
    } else {
      showSyncStatus(response.error || 'Clear failed', true);
    }
  } catch (error) {
    showSyncStatus('Error clearing data', true);
  } finally {
    clearBtn.disabled = false;
  }
}

async function updateJobStatus(jobId, newStatus) {
  const job = allJobs.find(j => j.id === jobId);
  if (!job) return;

  job.status = newStatus;
  job.lastUpdated = new Date().toISOString();

  try {
    const response = await sendMessageWithTimeout({ action: 'updateJob', job }, 15000);
    if (response.success) {
      allJobs = response.jobs || [];
      applyFilters();
      showSyncStatus('Status updated', false);
      setTimeout(() => showSyncStatus('', false), 1500);
    } else {
      showSyncStatus(response.error || 'Update failed', true);
    }
  } catch (error) {
    showSyncStatus('Error updating status', true);
  }
}

async function updateJobNotes(jobId, notes) {
  const job = allJobs.find(j => j.id === jobId);
  if (!job) return;

  job.notes = notes;

  try {
    const response = await sendMessageWithTimeout({ action: 'updateJob', job }, 15000);
    if (response.success) allJobs = response.jobs || [];
  } catch (error) {
    console.error('Error updating notes:', error);
  }
}

async function deleteJob(jobId) {
  if (!confirm('Are you sure you want to delete this job?')) return;

  try {
    const response = await sendMessageWithTimeout({ action: 'deleteJob', jobId }, 15000);
    if (response.success) {
      allJobs = response.jobs || [];
      applyFilters();
      showSyncStatus('Job deleted', false);
      setTimeout(() => showSyncStatus('', false), 1500);
    } else {
      showSyncStatus(response.error || 'Delete failed', true);
    }
  } catch (error) {
    showSyncStatus('Error deleting job', true);
  }
}

function showSyncStatus(message, isError) {
  if (!syncStatus) return;
  syncStatus.textContent = message || '';
  syncStatus.className = 'sync-status' + (isError ? ' error' : '');
}

// Make functions available globally for inline handlers
window.updateJobStatus = updateJobStatus;
window.updateJobNotes = updateJobNotes;
window.deleteJob = deleteJob;
window.openEmail = openEmail;

