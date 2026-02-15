import { Signal } from '../types';
import { GitHub } from '@actions/github/lib/utils';
type Octokit = InstanceType<typeof GitHub>;
/**
 * Analyze PR content for AI-generated patterns
 */
export declare function analyzeContent(octokit: Octokit, owner: string, repo: string, prNumber: number, prTitle: string, prBody: string | null): Promise<Signal[]>;
export {};
