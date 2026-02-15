import { Signal } from '../types';
import { GitHub } from '@actions/github/lib/utils';
type Octokit = InstanceType<typeof GitHub>;
/**
 * Analyze the PR author for bot/AI signals
 */
export declare function analyzeAuthor(octokit: Octokit, owner: string, repo: string, prAuthor: string, prAuthorType: string, maxAccountAgeDays: number): Promise<Signal[]>;
export {};
