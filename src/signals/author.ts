import { Signal } from '../types';
import { GitHub } from '@actions/github/lib/utils';

type Octokit = InstanceType<typeof GitHub>;

/**
 * Analyze the PR author for bot/AI signals
 */
export async function analyzeAuthor(
  octokit: Octokit,
  owner: string,
  repo: string,
  prAuthor: string,
  prAuthorType: string,
  maxAccountAgeDays: number
): Promise<Signal[]> {
  const signals: Signal[] = [];

  // Signal: Is a bot account
  if (prAuthorType === 'Bot' || prAuthor.endsWith('[bot]')) {
    signals.push({
      name: 'bot-account',
      description: 'Author is a bot account',
      weight: 40,
      fired: true,
      details: `${prAuthor} is a ${prAuthorType} account`,
    });
  }

  // Signal: Known AI coding agents
  const knownAgents = [
    'copilot-swe-agent[bot]',
    'devin-ai[bot]',
    'coderabbit[bot]',
    'sweep-ai[bot]',
    'ellipsis-dev[bot]',
  ];
  if (knownAgents.some(a => prAuthor.toLowerCase().includes(a.toLowerCase().replace('[bot]', '')))) {
    signals.push({
      name: 'known-ai-agent',
      description: 'Author is a known AI coding agent',
      weight: 50,
      fired: true,
      details: `${prAuthor} matches known AI agent pattern`,
    });
  }

  // Signal: New account
  try {
    const { data: user } = await octokit.rest.users.getByUsername({ username: prAuthor.replace('[bot]', '') });
    const accountAge = (Date.now() - new Date(user.created_at).getTime()) / (1000 * 60 * 60 * 24);
    if (accountAge < maxAccountAgeDays) {
      signals.push({
        name: 'new-account',
        description: `Account is less than ${maxAccountAgeDays} days old`,
        weight: 25,
        fired: true,
        details: `Account created ${Math.floor(accountAge)} days ago`,
      });
    }

    // Signal: No prior contributions to this repo
    try {
      const { data: events } = await octokit.rest.activity.listRepoEvents({ owner, repo, per_page: 100 });
      const authorEvents = events.filter((e: any) => e.actor?.login === prAuthor);
      if (authorEvents.length <= 1) {
        signals.push({
          name: 'no-prior-contributions',
          description: 'Author has no prior activity in this repo',
          weight: 15,
          fired: true,
          details: `${authorEvents.length} prior events found`,
        });
      }
    } catch {
      // Can't check events, skip
    }

    // Signal: Account has very few repos and followers (likely throwaway)
    if (user.public_repos <= 1 && user.followers === 0 && accountAge < 90) {
      signals.push({
        name: 'empty-profile',
        description: 'Account has an empty profile (no repos, no followers)',
        weight: 20,
        fired: true,
        details: `${user.public_repos} repos, ${user.followers} followers`,
      });
    }
  } catch {
    // User not found or API error, skip
  }

  return signals;
}
