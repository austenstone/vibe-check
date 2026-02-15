import { Signal } from '../types';
import { GitHub } from '@actions/github/lib/utils';
type Octokit = InstanceType<typeof GitHub>;
/**
 * Analyze behavioral patterns that suggest automated PR submission
 */
export declare function analyzeBehavior(octokit: Octokit, owner: string, repo: string, prAuthor: string, prCreatedAt: string): Promise<Signal[]>;
export {};
