// Storage management for job applications
class StorageManager {
  static async getJobs() {
    const result = await chrome.storage.local.get(['jobs']);
    return result.jobs || [];
  }

  static async saveJobs(jobs) {
    await chrome.storage.local.set({ jobs });
  }

  static async addOrUpdateJob(newJob) {
    const jobs = await this.getJobs();
    const normalizedCompany = this.normalizeCompany(newJob.company);
    const normalizedRole = this.normalizeRole(newJob.role);
    
    // Find existing job by normalized company + role
    const existingIndex = jobs.findIndex(job => 
      this.normalizeCompany(job.company) === normalizedCompany &&
      this.normalizeRole(job.role) === normalizedRole
    );

    if (existingIndex >= 0) {
      // Update existing job with priority rules
      const existing = jobs[existingIndex];
      const statusPriority = { 'Offer': 4, 'Interview': 3, 'Rejected': 2, 'Applied': 1, 'Ghosted': 0 };
      
      // Use higher priority status
      if (statusPriority[newJob.status] > statusPriority[existing.status]) {
        existing.status = newJob.status;
      }
      
      // Update other fields
      existing.lastUpdated = newJob.lastUpdated;
      existing.lastEmailSubject = newJob.lastEmailSubject;
      existing.lastEmailFrom = newJob.lastEmailFrom;
      if (newJob.source) existing.source = newJob.source;
      
      jobs[existingIndex] = existing;
    } else {
      // Add new job
      if (!newJob.id) {
        newJob.id = Date.now().toString() + Math.random().toString(36).substr(2, 9);
      }
      jobs.push(newJob);
    }

    await this.saveJobs(jobs);
    return jobs;
  }

  static normalizeCompany(company) {
    if (!company) return '';
    return company.toLowerCase().trim().replace(/[^a-z0-9]/g, '');
  }

  static normalizeRole(role) {
    if (!role) return '';
    return role.toLowerCase().trim().replace(/[^a-z0-9]/g, '');
  }

  static async clearAll() {
    await chrome.storage.local.remove(['jobs']);
  }

  static async exportCSV() {
    const jobs = await this.getJobs();
    if (jobs.length === 0) return '';

    const headers = ['Company', 'Role', 'Status', 'Last Updated', 'Source', 'Notes'];
    const rows = jobs.map(job => [
      job.company || '',
      job.role || '',
      job.status || '',
      job.lastUpdated || '',
      job.source || '',
      (job.notes || '').replace(/"/g, '""')
    ]);

    const csv = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    return csv;
  }

  static async updateGhostedStatus() {
    const jobs = await this.getJobs();
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    let updated = false;
    for (let job of jobs) {
      if (job.status === 'Applied' && job.lastUpdated) {
        const lastUpdated = new Date(job.lastUpdated);
        if (lastUpdated < thirtyDaysAgo) {
          job.status = 'Ghosted';
          updated = true;
        }
      }
    }

    if (updated) {
      await this.saveJobs(jobs);
    }
    return jobs;
  }
}
