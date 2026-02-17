import { Signal, VibeCheckResult, Config } from './types';

const SENSITIVITY_MULTIPLIER: Record<string, number> = {
  low: 0.7,
  medium: 1.0,
  high: 1.4,
};

export type Severity = 'high' | 'medium' | 'low';

export function getSignalSeverity(signal: Signal): Severity {
  if (signal.weight >= 30) return 'high';
  if (signal.weight >= 15) return 'medium';
  return 'low';
}

export function groupBySeverity(signals: Signal[]): Record<Severity, Signal[]> {
  const groups: Record<Severity, Signal[]> = { high: [], medium: [], low: [] };
  for (const s of signals) {
    groups[getSignalSeverity(s)].push(s);
  }
  return groups;
}

const SEVERITY_EMOJI: Record<Severity, string> = {
  high: '🔴',
  medium: '🟡',
  low: '🟢',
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

  // Generate human-readable summary (PR comment)
  const summary = flagged
    ? formatComment(firedSignals, confidence)
    : `🧿 **Vibe Check Passed** (confidence: ${confidence}%)`;

  return { flagged, confidence, signals: firedSignals, summary };
}

function formatComment(firedSignals: Signal[], confidence: number): string {
  const grouped = groupBySeverity(firedSignals);
  let md = `🧿 **Vibe Check Failed** — confidence: **${confidence}%**\n\n`;
  md += `This PR triggered **${firedSignals.length}** detection signal${firedSignals.length === 1 ? '' : 's'}.\n\n`;

  for (const severity of ['high', 'medium', 'low'] as Severity[]) {
    const signals = grouped[severity];
    if (signals.length === 0) continue;
    md += `### ${SEVERITY_EMOJI[severity]} ${severity.charAt(0).toUpperCase() + severity.slice(1)} Severity\n\n`;
    md += '| Signal | Description | Weight |\n|--------|-------------|--------|\n';
    for (const s of signals.sort((a, b) => b.weight - a.weight)) {
      md += `| \`${s.name}\` | ${s.description}${s.details ? ` — _${s.details}_` : ''} | ${s.weight} |\n`;
    }
    md += '\n';
  }

  md += '---\n';
  md += '_This check helps maintainers identify potentially AI-generated PRs. ';
  md += 'If this is a legitimate contribution, please engage with the maintainers to explain your changes._\n\n';
  md += '🧿 [Vibe Check](https://github.com/austenstone/vibe-check)';
  return md;
}

/**
 * Generate a rich markdown job summary for GITHUB_STEP_SUMMARY
 */
export function generateJobSummary(result: VibeCheckResult, prNumber: number, prAuthor: string): string {
  const statusEmoji = result.flagged ? '🚨' : '✅';
  const statusText = result.flagged ? 'Failed' : 'Passed';

  let md = `# 🧿 Vibe Check ${statusText} ${statusEmoji}\n\n`;
  md += `| | |\n|---|---|\n`;
  md += `| **PR** | #${prNumber} |\n`;
  md += `| **Author** | @${prAuthor} |\n`;
  md += `| **Confidence** | ${result.confidence}% |\n`;
  md += `| **Status** | ${statusText} |\n\n`;

  if (!result.flagged) {
    md += `> No concerning signals detected. This PR looks legitimate.\n`;
    return md;
  }

  const grouped = groupBySeverity(result.signals);

  for (const severity of ['high', 'medium', 'low'] as Severity[]) {
    const signals = grouped[severity];
    if (signals.length === 0) continue;
    md += `## ${SEVERITY_EMOJI[severity]} ${severity.charAt(0).toUpperCase() + severity.slice(1)} Severity\n\n`;
    for (const s of signals.sort((a, b) => b.weight - a.weight)) {
      md += `- **${s.name}** (weight: ${s.weight}) — ${s.description}`;
      if (s.details) md += `\n  > ${s.details}`;
      md += '\n';
    }
    md += '\n';
  }

  // Confidence breakdown bar
  md += `## Confidence Breakdown\n\n`;
  md += `\`\`\`\n`;
  const barWidth = 40;
  const filled = Math.round((result.confidence / 100) * barWidth);
  md += `[${'█'.repeat(filled)}${'░'.repeat(barWidth - filled)}] ${result.confidence}%\n`;
  md += `\`\`\`\n`;

  return md;
}
