import { Signal } from '../types';
import { GitHub } from '@actions/github/lib/utils';

type Octokit = InstanceType<typeof GitHub>;

/**
 * Analyze behavioral patterns that suggest automated PR submission
 */
export async function analyzeBehavior(
  octokit: Octokit,
  owner: string,
  repo: string,
  prAuthor: string,
  prCreatedAt: string
): Promise<Signal[]> {
  const signals: Signal[] = [];

  // Signal: Fork-to-PR speed (bots fork and PR within minutes)
  try {
    const { data: forks } = await octokit.rest.repos.listForks({ owner, repo, sort: 'newest', per_page: 10 });
    const authorFork = forks.find((f: any) => f.owner?.login === prAuthor);
    if (authorFork) {
      const forkTime = new Date(authorFork.created_at as string).getTime();
      const prTime = new Date(prCreatedAt).getTime();
      const minutesBetween = (prTime - forkTime) / (1000 * 60);

      if (minutesBetween < 10) {
        signals.push({
          name: 'speed-fork-to-pr',
          description: 'PR opened within minutes of forking the repo',
          weight: 30,
          fired: true,
          details: `Forked ${Math.floor(minutesBetween)} minutes before opening PR`,
        });
      } else if (minutesBetween < 30) {
        signals.push({
          name: 'fast-fork-to-pr',
          description: 'PR opened shortly after forking the repo',
          weight: 15,
          fired: true,
          details: `Forked ${Math.floor(minutesBetween)} minutes before opening PR`,
        });
      }
    }
  } catch {
    // Can't check forks, skip
  }

  // Signal: Rapid multi-repo PR spam (same author opening PRs across repos)
  try {
    const { data: events } = await octokit.rest.activity.listPublicEventsForUser({
      username: prAuthor.replace('[bot]', ''),
      per_page: 30,
    });

    const recentPREvents = events.filter((e: any) => {
      if (e.type !== 'PullRequestEvent') return false;
      const eventAge = (Date.now() - new Date(e.created_at ?? '').getTime()) / (1000 * 60 * 60);
      return eventAge < 24; // Last 24 hours
    });

    const uniqueRepos = new Set(recentPREvents.map((e: any) => e.repo.name));
    if (uniqueRepos.size >= 3) {
      signals.push({
        name: 'multi-repo-spam',
        description: 'Author opened PRs to multiple repos in the last 24 hours',
        weight: 35,
        fired: true,
        details: `${recentPREvents.length} PRs across ${uniqueRepos.size} repos in 24h`,
      });
    }
  } catch {
    // Can't check public events, skip
  }

  // Signal: PR opened during unusual hours with perfect formatting
  // (bots don't sleep, humans make typos at 3 AM)
  const prHour = new Date(prCreatedAt).getUTCHours();
  // This is a weak signal, only contributes if combined with others
  if (prHour >= 2 && prHour <= 6) {
    signals.push({
      name: 'odd-hours',
      description: 'PR opened during unusual hours (UTC)',
      weight: 5,
      fired: true,
      details: `Opened at ${prHour}:00 UTC`,
    });
  }

  return signals;
}
