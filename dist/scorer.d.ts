import { Signal, VibeCheckResult, Config } from './types';
export type Severity = 'high' | 'medium' | 'low';
export declare function getSignalSeverity(signal: Signal): Severity;
export declare function groupBySeverity(signals: Signal[]): Record<Severity, Signal[]>;
/**
 * Calculate a confidence score from all detected signals
 */
export declare function calculateScore(signals: Signal[], sensitivity: Config['sensitivity']): VibeCheckResult;
/**
 * Generate a rich markdown job summary for GITHUB_STEP_SUMMARY
 */
export declare function generateJobSummary(result: VibeCheckResult, prNumber: number, prAuthor: string): string;
