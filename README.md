# 🧿 Vibe Check

**Ward off bad vibes from your repo.**

A GitHub Action that detects and manages AI-generated slop pull requests — protecting open source maintainers from the flood of low-quality, vibe-coded contributions.

[![GitHub Action](https://img.shields.io/badge/GitHub%20Action-🧿%20Vibe%20Check-7B68EE?style=flat-square)](https://github.com/austenstone/vibe-check)

## The Problem

AI coding agents are flooding open source projects with low-quality PRs. Maintainers are drowning:

- **1 in 10** AI PRs meet project standards ([The Register](https://www.theregister.com/2026/02/03/github_kill_switch_pull_requests_ai/))
- curl **shut down its bug bounty** after 7 AI submissions in 16 hours
- Matplotlib maintainer got a **hit piece published by an AI agent** after rejecting its PR
- Ghostty and tldraw **stopped accepting external PRs** entirely

Vibe Check gives maintainers back control.

## Quick Start

```yaml
name: 🧿 Vibe Check
on:
  pull_request:
    types: [opened]

jobs:
  vibe-check:
    runs-on: ubuntu-latest
    permissions:
      pull-requests: write
      issues: write
    steps:
      - uses: austenstone/vibe-check@v1
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
```

## What It Detects

### 🔴 High Confidence Signals
| Signal | What it catches | Weight |
|--------|-----------------|--------|
| `known-ai-agent` | Known AI coding bots (copilot-swe-agent, devin-ai, etc.) | 50 |
| `bot-account` | GitHub bot accounts (`[bot]` suffix) | 40 |
| `multi-repo-spam` | Same author opening PRs across 3+ repos in 24h | 35 |
| `speed-fork-to-pr` | PR opened within minutes of forking | 30 |

### 🟡 Medium Confidence Signals
| Signal | What it catches | Weight |
|--------|-----------------|--------|
| `new-account` | Account less than 30 days old | 25 |
| `mass-reformatting` | PR is mostly whitespace/formatting changes | 25 |
| `slop-title` | Classic slop titles ("fix typo", "improve readability") | 20 |
| `verbose-comments` | Overly verbose AI-style comments ("This function takes...") | 20 |
| `empty-profile` | Account with no repos, no followers | 20 |
| `no-prior-contributions` | Author has never contributed to this repo | 15 |
| `unused-imports` | Adds imports that aren't used in the changed code | 15 |
| `generic-variable-names` | Uses `data`, `result`, `temp`, `item` etc. excessively | 15 |
| `dead-code` | Dead code, debug statements, or unreachable logic | 15 |
| `ai-description-pattern` | PR description matches AI templates | 15 |
| `fast-fork-to-pr` | PR opened within 30 min of forking | 15 |

### 🟢 Low Confidence Signals
| Signal | What it catches | Weight |
|--------|-----------------|--------|
| `no-linked-issue` | No issue reference + short description | 10 |
| `trivial-change` | Single file, <5 lines changed | 10 |
| `vague-todos` | Vague TODO/FIXME comments without context | 10 |
| `odd-hours` | PR opened at unusual hours (weak signal) | 5 |

## Example Output

### Job Summary

When the action runs, it writes a rich summary to the GitHub Actions job summary:

```
# 🧿 Vibe Check Failed 🚨

| | |
|---|---|
| **PR** | #42 |
| **Author** | @totally-not-a-bot |
| **Confidence** | 75% |
| **Status** | Failed |

## 🔴 High Severity

- **speed-fork-to-pr** (weight: 30) — PR opened within minutes of forking the repo
  > Forked 3 minutes before opening PR
- **multi-repo-spam** (weight: 35) — Author opened PRs to multiple repos in the last 24 hours
  > 8 PRs across 5 repos in 24h

## 🟡 Medium Severity

- **verbose-comments** (weight: 20) — Code contains overly verbose, AI-style explanatory comments
  > 7 verbose comments detected (e.g., "This function takes...")
- **generic-variable-names** (weight: 15) — Code uses many generic, non-descriptive variable names
  > Generic names found: data, result, temp, item

## Confidence Breakdown

█████████████████████████████░░░░░░░░░░░ 75%
```

### PR Comment

The action also posts a comment on the PR with a table grouped by severity:

> 🧿 **Vibe Check Failed** — confidence: **75%**
>
> This PR triggered **4** detection signals.
>
> ### 🔴 High Severity
>
> | Signal | Description | Weight |
> |--------|-------------|--------|
> | `speed-fork-to-pr` | PR opened within minutes of forking the repo — _Forked 3 minutes before opening PR_ | 30 |
> | `multi-repo-spam` | Author opened PRs to multiple repos in the last 24 hours — _8 PRs across 5 repos in 24h_ | 35 |

## Configuration

```yaml
- uses: austenstone/vibe-check@v1
  with:
    # Detection sensitivity: low, medium, high
    sensitivity: 'medium'
    
    # Actions to take: label, comment, close (comma-separated)
    action-on-detect: 'label,comment'
    
    # Label to apply to flagged PRs
    label: 'vibe-check-failed'
    
    # Minimum confidence to auto-close (0-100)
    close-threshold: '90'
    
    # Bots to allow through (comma-separated)
    allowlist: 'dependabot[bot],renovate[bot],github-actions[bot]'
    
    # Flag accounts newer than N days
    max-account-age-days: '30'
```

### Sensitivity Levels

| Level | Threshold | Use case |
|-------|-----------|----------|
| `low` | 50% confidence to flag | Established projects, minimal false positives |
| `medium` | 35% confidence to flag | **Default.** Balanced detection |
| `high` | 20% confidence to flag | High-profile projects under heavy bot attack |

## Actions

### Label Only (default)
Applies a `vibe-check-failed` label. Maintainers review manually.

### Comment
Posts a detailed analysis comment explaining which signals fired and why, grouped by severity.

### Auto-Close
When confidence exceeds `close-threshold` (default 90%), automatically closes the PR. Use with caution — recommended only for repos under active spam attack.

## Outputs

| Output | Description |
|--------|-------------|
| `is-flagged` | `true` if the PR was flagged |
| `confidence` | Score from 0-100 |
| `signals` | JSON array of fired signals |

### Using Outputs

```yaml
- uses: austenstone/vibe-check@v1
  id: vibe
  
- if: steps.vibe.outputs.is-flagged == 'true'
  run: echo "PR flagged with confidence ${{ steps.vibe.outputs.confidence }}%"
```

### Conditional Workflows

```yaml
# Block merge if flagged
- uses: austenstone/vibe-check@v1
  id: vibe
- if: steps.vibe.outputs.is-flagged == 'true'
  run: |
    echo "::error::Vibe Check failed with ${{ steps.vibe.outputs.confidence }}% confidence"
    exit 1
```

## Philosophy

Vibe Check is not anti-AI. It's anti-slop.

Good AI-assisted contributions are welcome — they're opened by humans who understand the code, follow contributing guidelines, and engage with maintainers. Vibe Check targets the **autonomous spray-and-pray bots** that dump low-effort PRs across repos without understanding or caring about the project.

The 🧿 (nazar amulet / evil eye) wards off bad vibes. That's what this does for your repo.

## License

MIT
