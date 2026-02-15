export interface Signal {
  name: string;
  description: string;
  weight: number; // 0-100 contribution to final score
  fired: boolean;
  details?: string;
}

export interface VibeCheckResult {
  flagged: boolean;
  confidence: number; // 0-100
  signals: Signal[];
  summary: string;
}

export interface Config {
  sensitivity: 'low' | 'medium' | 'high';
  actions: string[];
  label: string;
  closeThreshold: number;
  allowlist: string[];
  maxAccountAgeDays: number;
}
