// Email classification logic
class EmailClassifier {
  static classifyEmail(subject, snippet, from) {
    const text = `${subject} ${snippet}`.toLowerCase();
    
    // Priority: Offer > Interview > Rejected > Applied
    if (this.isOffer(text)) {
      return 'Offer';
    }
    if (this.isInterview(text)) {
      return 'Interview';
    }
    if (this.isRejected(text)) {
      return 'Rejected';
    }
    if (this.isApplication(text)) {
      return 'Applied';
    }
    
    return 'Applied'; // Default
  }

  static isOffer(text) {
    const offerKeywords = [
      'offer', 'congratulations', 'we are pleased', 'we\'d like to offer',
      'job offer', 'position offer', 'extending an offer', 'delighted to offer'
    ];
    return offerKeywords.some(keyword => text.includes(keyword));
  }

  static isInterview(text) {
    const interviewKeywords = [
      'interview', 'scheduling', 'phone screen', 'technical interview',
      'video call', 'zoom', 'meet', 'calendar invite', 'interview invitation',
      'next steps', 'would like to schedule', 'availability'
    ];
    return interviewKeywords.some(keyword => text.includes(keyword));
  }

  static isRejected(text) {
    const rejectedKeywords = [
      'unfortunately', 'regret', 'not moving forward', 'not selected',
      'other candidates', 'we\'ve decided', 'not a fit', 'declined',
      'thank you for your interest', 'we will not be proceeding'
    ];
    return rejectedKeywords.some(keyword => text.includes(keyword));
  }

  static isApplication(text) {
    const applicationKeywords = [
      'application', 'applied', 'thank you for applying', 'received your application',
      'application received', 'application submitted', 'position', 'role'
    ];
    return applicationKeywords.some(keyword => text.includes(keyword));
  }

  static extractCompany(subject, from) {
    // Try to extract from sender email domain
    if (from) {
      const emailMatch = from.match(/@([^.]+\.)?([^.]+)\./);
      if (emailMatch) {
        const domain = emailMatch[2];
        // Skip common email providers
        const skipDomains = ['gmail', 'outlook', 'yahoo', 'hotmail', 'icloud', 'mail'];
        if (!skipDomains.includes(domain.toLowerCase())) {
          return domain.charAt(0).toUpperCase() + domain.slice(1);
        }
      }
      
      // Try to extract from display name
      const nameMatch = from.match(/^"?([^"<]+)"?/);
      if (nameMatch) {
        const name = nameMatch[1].trim();
        // Remove common prefixes
        const cleaned = name.replace(/^(hr|recruiting|talent|hiring|careers?|noreply|no-reply)@?/i, '');
        if (cleaned && cleaned.length > 2) {
          return cleaned;
        }
      }
    }

    // Try to extract from subject
    if (subject) {
      // Patterns like "Application for [Company]" or "[Company] - Position"
      const patterns = [
        /(?:at|@|from)\s+([A-Z][a-zA-Z0-9\s&]+?)(?:\s|$|,|:)/,
        /^([A-Z][a-zA-Z0-9\s&]+?)(?:\s*[-–—]\s*|:\s*)/,
        /(?:position|role|job)\s+(?:at|with)\s+([A-Z][a-zA-Z0-9\s&]+?)(?:\s|$|,|:)/
      ];
      
      for (const pattern of patterns) {
        const match = subject.match(pattern);
        if (match && match[1]) {
          const company = match[1].trim();
          if (company.length > 1 && company.length < 50) {
            return company;
          }
        }
      }
    }

    return 'Unknown Company';
  }

  static extractRole(subject) {
    if (!subject) return 'Unknown Role';

    // Patterns like "Application for [Role]", "[Role] position", "[Role] role"
    const patterns = [
      /(?:application|applying)\s+(?:for|to)\s+(?:the\s+)?([^,]+?)(?:\s+position|\s+role|$|,)/i,
      /(?:position|role|job):\s*([^,]+?)(?:\s+at|$|,)/i,
      /(?:looking for|seeking)\s+(?:a\s+)?([^,]+?)(?:\s+position|\s+role|$|,)/i,
      /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\s+(?:position|role|engineer|developer|manager|analyst|specialist)/i
    ];

    for (const pattern of patterns) {
      const match = subject.match(pattern);
      if (match && match[1]) {
        const role = match[1].trim();
        if (role.length > 2 && role.length < 100) {
          return role;
        }
      }
    }

    // Fallback: try to extract any capitalized phrase
    const words = subject.split(/\s+/);
    const capitalized = words.filter(w => /^[A-Z]/.test(w) && w.length > 2);
    if (capitalized.length > 0) {
      return capitalized.slice(0, 3).join(' ');
    }

    return 'Unknown Role';
  }

  static createJobFromEmail(subject, snippet, from, date, source) {
    const company = this.extractCompany(subject, from);
    const role = this.extractRole(subject);
    const status = this.classifyEmail(subject, snippet, from);

    return {
      company,
      role,
      status,
      lastUpdated: date || new Date().toISOString(),
      source: source || 'Unknown',
      lastEmailSubject: subject || '',
      lastEmailFrom: from || '',
      notes: ''
    };
  }
}
