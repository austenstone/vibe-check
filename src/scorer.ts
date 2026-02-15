import { Signal, VibeCheckResult, Config } from './types';

const SENSITIVITY_MULTIPLIER: Record<string, number> = {
  low: 0.7,
  medium: 1.0,
  high: 1.4,
};

/**
 * Calculate a confidence score from all detected signals
 */
export function calculateScore(signals: Signal[], sensitivity: Config['sensitivity']): VibeCheckResult {
  const firedSignals = signals.filter(s => s.fired);
  const multiplier = SENSITIVITY_MULTIPLIER[sensitivity] ?? 1.0;

  // Weighted sum, capped at 100
  const rawScore = firedSignals.reduce((sum, s) => sum + s.weight, 0);
  const confidence = Math.min(100, Math.round(rawScore * multiplier));

  // Determine if flagged (threshold varies by sensitivity)
  const thresholds: Record<string, number> = {
    low: 50,
    medium: 35,
    high: 20,
  };
  const threshold = thresholds[sensitivity] ?? 35;
  const flagged = confidence >= threshold;

  // Generate human-readable summary
  const summary = flagged
    ? `🧿 **Vibe Check Failed** (confidence: ${confidence}%)\n\n` +
      `This PR triggered ${firedSignals.length} detection signal${firedSignals.length === 1 ? '' : 's'}:\n\n` +
      firedSignals
        .sort((a, b) => b.weight - a.weight)
        .map(s => `- **${s.name}** — ${s.description}${s.details ? ` (${s.details})` : ''}`)
        .join('\n') +
      '\n\n---\n' +
      '_This check helps maintainers identify potentially AI-generated PRs. ' +
      'If this is a legitimate contribution, please engage with the maintainers to explain your changes._\n\n' +
      '🧿 [Vibe Check](https://github.com/austenstone/vibe-check)'
    : `🧿 **Vibe Check Passed** (confidence: ${confidence}%)`;

  return { flagged, confidence, signals: firedSignals, summary };
}
