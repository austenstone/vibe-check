import * as core from '@actions/core';
import * as github from '@actions/github';
import { Config } from './types';
import { analyzeAuthor } from './signals/author';
import { analyzeContent } from './signals/content';
import { analyzeBehavior } from './signals/behavior';
import { calculateScore, generateJobSummary } from './scorer';
import * as fs from 'fs';

async function run(): Promise<void> {
  try {
    const token = core.getInput('github-token', { required: true });
    const octokit = github.getOctokit(token);
    const context = github.context;

    if (!context.payload.pull_request) {
      core.info('Not a pull request event, skipping.');
      return;
    }

    const pr = context.payload.pull_request;
    const owner = context.repo.owner;
    const repo = context.repo.repo;
    const prNumber = pr.number;
    const prAuthor = pr.user?.login ?? '';
    const prAuthorType = pr.user?.type ?? 'User';
    const prTitle = pr.title ?? '';
    const prBody = pr.body ?? '';
    const prCreatedAt = pr.created_at ?? new Date().toISOString();

    const config: Config = {
      sensitivity: core.getInput('sensitivity') as Config['sensitivity'],
      actions: core.getInput('action-on-detect').split(',').map(s => s.trim()),
      label: core.getInput('label'),
      closeThreshold: parseInt(core.getInput('close-threshold'), 10),
      allowlist: core.getInput('allowlist').split(',').map(s => s.trim()).filter(Boolean),
      maxAccountAgeDays: parseInt(core.getInput('max-account-age-days'), 10),
    };

    core.info(`🧿 Vibe Check — analyzing PR #${prNumber} by ${prAuthor}`);

    // Check allowlist
    if (config.allowlist.includes(prAuthor)) {
      core.info(`✅ ${prAuthor} is on the allowlist, skipping.`);
      core.setOutput('is-flagged', 'false');
      core.setOutput('confidence', '0');
      core.setOutput('signals', '[]');
      return;
    }

    // Run all signal detectors in parallel
    const [authorSignals, contentSignals, behaviorSignals] = await Promise.all([
      analyzeAuthor(octokit, owner, repo, prAuthor, prAuthorType, config.maxAccountAgeDays),
      analyzeContent(octokit, owner, repo, prNumber, prTitle, prBody),
      analyzeBehavior(octokit, owner, repo, prAuthor, prCreatedAt),
    ]);

    const allSignals = [...authorSignals, ...contentSignals, ...behaviorSignals];
    const result = calculateScore(allSignals, config.sensitivity);

    // Set outputs
    core.setOutput('is-flagged', result.flagged.toString());
    core.setOutput('confidence', result.confidence.toString());
    core.setOutput('signals', JSON.stringify(result.signals));

    // Write job summary
    const jobSummary = generateJobSummary(result, prNumber, prAuthor);
    const summaryFile = process.env.GITHUB_STEP_SUMMARY;
    if (summaryFile) {
      fs.appendFileSync(summaryFile, jobSummary);
    }

    if (!result.flagged) {
      core.info(`✅ Vibe Check passed (confidence: ${result.confidence}%)`);
      return;
    }

    core.warning(`🧿 Vibe Check failed (confidence: ${result.confidence}%)`);
    result.signals.forEach(s => core.info(`  ⚡ ${s.name}: ${s.description}`));

    // Execute actions
    if (config.actions.includes('label')) {
      try {
        // Ensure label exists
        try {
          await octokit.rest.issues.getLabel({ owner, repo, name: config.label });
        } catch {
          await octokit.rest.issues.createLabel({
            owner, repo,
            name: config.label,
            color: '7B68EE', // Medium slate blue — mystic vibe
            description: '🧿 Flagged by Vibe Check — potential AI-generated PR',
          });
        }
        await octokit.rest.issues.addLabels({ owner, repo, issue_number: prNumber, labels: [config.label] });
        core.info(`🏷️ Applied label: ${config.label}`);
      } catch (e) {
        core.warning(`Failed to apply label: ${e}`);
      }
    }

    if (config.actions.includes('comment')) {
      try {
        await octokit.rest.issues.createComment({
          owner, repo,
          issue_number: prNumber,
          body: result.summary,
        });
        core.info('💬 Posted comment with analysis');
      } catch (e) {
        core.warning(`Failed to post comment: ${e}`);
      }
    }

    if (config.actions.includes('close') && result.confidence >= config.closeThreshold) {
      try {
        await octokit.rest.pulls.update({
          owner, repo,
          pull_number: prNumber,
          state: 'closed',
        });
        core.info(`🚫 Closed PR (confidence ${result.confidence}% >= threshold ${config.closeThreshold}%)`);
      } catch (e) {
        core.warning(`Failed to close PR: ${e}`);
      }
    }
  } catch (error) {
    if (error instanceof Error) {
      core.setFailed(error.message);
    }
  }
}

run();
