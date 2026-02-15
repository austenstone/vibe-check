import { Signal } from '../types';
import { GitHub } from '@actions/github/lib/utils';

type Octokit = InstanceType<typeof GitHub>;

/**
 * Analyze PR content for AI-generated patterns
 */
export async function analyzeContent(
  octokit: Octokit,
  owner: string,
  repo: string,
  prNumber: number,
  prTitle: string,
  prBody: string | null
): Promise<Signal[]> {
  const signals: Signal[] = [];
  const body = prBody ?? '';

  // Signal: AI-style PR description patterns
  const aiDescriptionPatterns = [
    /^(This PR|This pull request|This change|This commit) (adds?|updates?|fixes?|implements?|improves?|refactors?|removes?)/i,
    /## (Summary|Changes|Description|What|Why)\n/i,
    /### (Before|After|Testing|Screenshots)\n/i,
    /- \[[ x]\] /g, // Checkbox lists that look auto-generated
  ];
  const descriptionMatches = aiDescriptionPatterns.filter(p => p.test(body)).length;
  if (descriptionMatches >= 2) {
    signals.push({
      name: 'ai-description-pattern',
      description: 'PR description matches common AI-generated templates',
      weight: 15,
      fired: true,
      details: `${descriptionMatches} AI template patterns detected`,
    });
  }

  // Signal: "Fix typo" one-liners (classic slop)
  const slopTitles = [
    /^fix(ed)?\s*(a\s+)?typo/i,
    /^update\s+readme/i,
    /^improve\s+(code\s+)?readability/i,
    /^refactor\s+for\s+(better\s+)?readability/i,
    /^add\s+missing\s+(semicolon|comma|bracket)/i,
    /^optimize\s+(code|performance)/i,
    /^clean\s*up\s+(code|unused)/i,
  ];
  if (slopTitles.some(p => p.test(prTitle))) {
    signals.push({
      name: 'slop-title',
      description: 'PR title matches known low-effort AI contribution pattern',
      weight: 20,
      fired: true,
      details: `Title: "${prTitle}"`,
    });
  }

  // Signal: Massive reformatting (AI loves to reformat everything)
  try {
    const { data: files } = await octokit.rest.pulls.listFiles({ owner, repo, pull_number: prNumber, per_page: 100 });
    const totalChanges = files.reduce((sum: number, f: any) => sum + f.changes, 0);
    const totalFiles = files.length;
    
    // Whitespace-only changes (reformatting)
    const whitespaceOnlyFiles = files.filter((f: any) => {
      // If additions ≈ deletions and filename hasn't changed, likely reformatting
      return f.additions > 0 && f.deletions > 0 && 
             Math.abs(f.additions - f.deletions) < 5 && 
             f.changes > 50;
    });

    if (whitespaceOnlyFiles.length > totalFiles * 0.5 && totalFiles > 3) {
      signals.push({
        name: 'mass-reformatting',
        description: 'PR appears to be mass code reformatting',
        weight: 25,
        fired: true,
        details: `${whitespaceOnlyFiles.length}/${totalFiles} files appear to be reformatted`,
      });
    }

    // Signal: Tiny change (< 5 lines) — classic "fix typo" slop
    if (totalChanges < 5 && totalFiles === 1) {
      signals.push({
        name: 'trivial-change',
        description: 'PR makes a trivially small change',
        weight: 10,
        fired: true,
        details: `${totalChanges} lines changed in ${totalFiles} file`,
      });
    }
  } catch {
    // Can't fetch files, skip
  }

  // Signal: No linked issue
  const issuePatterns = [
    /(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#\d+/gi,
    /#\d+/g,
  ];
  const hasLinkedIssue = issuePatterns.some(p => p.test(body));
  if (!hasLinkedIssue && body.length < 200) {
    signals.push({
      name: 'no-linked-issue',
      description: 'PR has no linked issue and a short description',
      weight: 10,
      fired: true,
      details: 'No issue reference found in PR body',
    });
  }

  return signals;
}
