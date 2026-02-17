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

  // Fetch diff patches for deeper analysis
  let patches: string[] = [];
  let fileContents: Array<{ filename: string; patch: string }> = [];
  try {
    const { data: files } = await octokit.rest.pulls.listFiles({ owner, repo, pull_number: prNumber, per_page: 100 });
    const totalChanges = files.reduce((sum: number, f: any) => sum + f.changes, 0);
    const totalFiles = files.length;

    patches = files.map((f: any) => f.patch ?? '').filter(Boolean);
    fileContents = files.map((f: any) => ({ filename: f.filename, patch: f.patch ?? '' }));

    // Signal: Massive reformatting (AI loves to reformat everything)
    const whitespaceOnlyFiles = files.filter((f: any) => {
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

  // ── NEW HEURISTICS ──

  // Combine all added lines from patches for analysis
  const addedLines = patches
    .flatMap(p => p.split('\n'))
    .filter(line => line.startsWith('+') && !line.startsWith('+++'))
    .map(line => line.slice(1));

  // Signal: Overly verbose comments
  const verboseCommentPatterns = [
    /\/\/\s*This (function|method|class|variable|constant) (takes?|accepts?|receives?|returns?|is used to|will)/i,
    /\/\/\s*(Initialize|Declare|Define|Create|Set up) (the|a|an) \w+ (variable|constant|array|object|instance)/i,
    /\/\/\s*(Import|Require) (the )?(necessary|required|needed) (modules?|packages?|libraries?|dependencies)/i,
    /\/\*\*?\s*\n?\s*\*?\s*This (function|method) (takes?|accepts?) .{20,} and (returns?|outputs?)/i,
    /\/\/\s*(Loop|Iterate) (through|over|across) (the|each|all)/i,
    /\/\/\s*Check (if|whether) /i,
    /\/\/\s*Return the (result|value|output|response|data)/i,
  ];
  const verboseCommentCount = addedLines.filter(line => 
    verboseCommentPatterns.some(p => p.test(line.trim()))
  ).length;
  if (verboseCommentCount >= 3) {
    signals.push({
      name: 'verbose-comments',
      description: 'Code contains overly verbose, AI-style explanatory comments',
      weight: 20,
      fired: true,
      details: `${verboseCommentCount} verbose comments detected (e.g., "This function takes...")`,
    });
  }

  // Signal: Unused imports (added imports that aren't referenced in added code)
  const importLines = addedLines.filter(line => 
    /^\s*(import\s|from\s|const\s+\w+\s*=\s*require\(|var\s+\w+\s*=\s*require\()/.test(line)
  );
  if (importLines.length > 0) {
    // Extract imported names
    const importedNames: string[] = [];
    for (const line of importLines) {
      // ES6: import { x, y } from ...  or  import x from ...
      const braceMatch = line.match(/import\s*\{([^}]+)\}/);
      if (braceMatch) {
        importedNames.push(...braceMatch[1].split(',').map(s => s.trim().split(/\s+as\s+/).pop()!.trim()));
      }
      const defaultMatch = line.match(/import\s+(\w+)\s+from/);
      if (defaultMatch) importedNames.push(defaultMatch[1]);
      // CJS: const x = require(...)
      const cjsMatch = line.match(/(?:const|var|let)\s+(\w+)\s*=\s*require\(/);
      if (cjsMatch) importedNames.push(cjsMatch[1]);
    }

    const nonImportAdded = addedLines.filter(line => 
      !/^\s*(import\s|from\s|const\s+\w+\s*=\s*require\()/.test(line)
    ).join('\n');

    const unusedImports = importedNames.filter(name => 
      name.length > 1 && !new RegExp(`\\b${name}\\b`).test(nonImportAdded)
    );

    if (unusedImports.length >= 2) {
      signals.push({
        name: 'unused-imports',
        description: 'PR adds imports that appear unused in the changed code',
        weight: 15,
        fired: true,
        details: `Potentially unused: ${unusedImports.slice(0, 5).join(', ')}`,
      });
    }
  }

  // Signal: Generic variable names
  const genericNamePattern = /\b(let|const|var)\s+(data|result|temp|tmp|item|items|val|value|obj|arr|list|res|ret|output|input|stuff|thing|foo|bar|baz)\b/g;
  const genericNameMatches = addedLines.filter(line => genericNamePattern.test(line));
  // Reset regex lastIndex
  genericNamePattern.lastIndex = 0;
  const uniqueGenericNames = new Set<string>();
  for (const line of addedLines) {
    let match;
    const re = /\b(?:let|const|var)\s+(data|result|temp|tmp|item|items|val|value|obj|arr|list|res|ret|output|input|stuff|thing|foo|bar|baz)\b/g;
    while ((match = re.exec(line)) !== null) {
      uniqueGenericNames.add(match[1]);
    }
  }
  if (uniqueGenericNames.size >= 3) {
    signals.push({
      name: 'generic-variable-names',
      description: 'Code uses many generic, non-descriptive variable names',
      weight: 15,
      fired: true,
      details: `Generic names found: ${[...uniqueGenericNames].slice(0, 6).join(', ')}`,
    });
  }

  // Signal: Dead/unreachable code patterns
  const deadCodePatterns = [
    /\breturn\b[^;]*;\s*\n\+\s*\S/,  // Code after return (checked across lines)
    /\bif\s*\(\s*(true|false|1|0)\s*\)/,  // if(true) or if(false)
    /\bwhile\s*\(\s*false\s*\)/,
    /\bconsole\.log\(/,  // leftover debug statements
  ];
  const deadCodeCount = addedLines.filter(line =>
    deadCodePatterns.some(p => p.test(line.trim()))
  ).length;
  if (deadCodeCount >= 3) {
    signals.push({
      name: 'dead-code',
      description: 'PR contains dead code, debug statements, or unreachable logic',
      weight: 15,
      fired: true,
      details: `${deadCodeCount} instances of dead/debug code detected`,
    });
  }

  // Signal: Vague TODO comments
  const vagueTodoPatterns = [
    /\/\/\s*TODO:?\s*$/i,
    /\/\/\s*TODO:?\s*(fix|add|update|implement|refactor|improve|handle|do)\s*(this|later|here|it)?\s*$/i,
    /\/\/\s*TODO:?\s*.{1,15}$/i,  // Very short TODOs
    /\/\/\s*FIXME:?\s*$/i,
    /\/\/\s*HACK:?\s*$/i,
  ];
  const vagueTodoCount = addedLines.filter(line =>
    vagueTodoPatterns.some(p => p.test(line.trim()))
  ).length;
  if (vagueTodoCount >= 2) {
    signals.push({
      name: 'vague-todos',
      description: 'PR adds vague TODO/FIXME comments without actionable context',
      weight: 10,
      fired: true,
      details: `${vagueTodoCount} vague TODO comments found`,
    });
  }

  return signals;
}
