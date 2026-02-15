export interface Signal {
    name: string;
    description: string;
    weight: number;
    fired: boolean;
    details?: string;
}
export interface VibeCheckResult {
    flagged: boolean;
    confidence: number;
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
