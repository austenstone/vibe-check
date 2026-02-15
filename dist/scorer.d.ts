import { Signal, VibeCheckResult, Config } from './types';
/**
 * Calculate a confidence score from all detected signals
 */
export declare function calculateScore(signals: Signal[], sensitivity: Config['sensitivity']): VibeCheckResult;
