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
| Signal | What it catches |
|--------|----------------|
| `known-ai-agent` | Known AI coding bots (copilot-swe-agent, devin-ai, etc.) |
| `bot-account` | GitHub bot accounts (`[bot]` suffix) |
| `multi-repo-spam` | Same author opening PRs across 3+ repos in 24h |
| `speed-fork-to-pr` | PR opened within minutes of forking |

### 🟡 Medium Confidence Signals
| Signal | What it catches |
|--------|----------------|
| `new-account` | Account less than 30 days old |
| `mass-reformatting` | PR is mostly whitespace/formatting changes |
| `slop-title` | Classic slop titles ("fix typo", "improve readability") |
| `empty-profile` | Account with no repos, no followers |

### 🟢 Low Confidence Signals  
| Signal | What it catches |
|--------|----------------|
| `ai-description-pattern` | PR description matches AI templates |
| `no-prior-contributions` | Author has never contributed to this repo |
| `no-linked-issue` | No issue reference + short description |
| `trivial-change` | Single file, <5 lines changed |
| `odd-hours` | PR opened at unusual hours (weak signal) |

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
Posts a detailed analysis comment explaining which signals fired and why.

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

## Philosophy

Vibe Check is not anti-AI. It's anti-slop.

Good AI-assisted contributions are welcome — they're opened by humans who understand the code, follow contributing guidelines, and engage with maintainers. Vibe Check targets the **autonomous spray-and-pray bots** that dump low-effort PRs across repos without understanding or caring about the project.

The 🧿 (nazar amulet / evil eye) wards off bad vibes. That's what this does for your repo.

## License

MIT
