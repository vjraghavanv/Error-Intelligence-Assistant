import * as crypto from 'crypto';
import {
  FailureGrouper,
  NormalizedError,
  FailureGroup,
} from '../../types';

export class StandardFailureGrouper implements FailureGrouper {
  private similarityThreshold: number;

  constructor(similarityThreshold: number = 0.7) {
    this.similarityThreshold = similarityThreshold;
  }

  group(errors: NormalizedError[]): FailureGroup[] {
    if (errors.length === 0) {
      return [];
    }

    // First pass: group by exact fingerprint
    const fingerprintGroups = this.groupByFingerprint(errors);

    // Second pass: merge similar groups based on message and stack trace similarity
    const mergedGroups = this.mergeSimilarGroups(fingerprintGroups);

    // Generate labels and select representative errors
    const finalGroups = mergedGroups.map(group => this.finalizeGroup(group));

    return finalGroups;
  }

  private groupByFingerprint(errors: NormalizedError[]): Map<string, NormalizedError[]> {
    const groups = new Map<string, NormalizedError[]>();

    for (const error of errors) {
      const fingerprint = error.fingerprint;
      if (!groups.has(fingerprint)) {
        groups.set(fingerprint, []);
      }
      groups.get(fingerprint)!.push(error);
    }

    return groups;
  }

  private mergeSimilarGroups(
    fingerprintGroups: Map<string, NormalizedError[]>
  ): NormalizedError[][] {
    const groupsList = Array.from(fingerprintGroups.values());
    const merged: NormalizedError[][] = [];
    const used = new Set<number>();

    for (let i = 0; i < groupsList.length; i++) {
      if (used.has(i)) continue;

      const currentGroup = [...groupsList[i]];
      used.add(i);

      // Try to merge with other groups
      for (let j = i + 1; j < groupsList.length; j++) {
        if (used.has(j)) continue;

        const otherGroup = groupsList[j];
        
        // Compare representative errors from each group
        const similarity = this.calculateGroupSimilarity(
          currentGroup[0],
          otherGroup[0]
        );

        if (similarity >= this.similarityThreshold) {
          currentGroup.push(...otherGroup);
          used.add(j);
        }
      }

      merged.push(currentGroup);
    }

    return merged;
  }

  private calculateGroupSimilarity(error1: NormalizedError, error2: NormalizedError): number {
    const messageSimilarity = this.calculateMessageSimilarity(
      error1.message,
      error2.message
    );
    const stackSimilarity = this.calculateStackTraceSimilarity(
      error1.stackTrace,
      error2.stackTrace
    );

    // Weight message similarity at 40% and stack trace similarity at 60%
    return messageSimilarity * 0.4 + stackSimilarity * 0.6;
  }

  private calculateMessageSimilarity(message1: string, message2: string): number {
    // Normalize messages for comparison
    const norm1 = this.normalizeForComparison(message1);
    const norm2 = this.normalizeForComparison(message2);

    if (norm1 === norm2) return 1.0;

    // Use Levenshtein-based similarity
    return this.levenshteinSimilarity(norm1, norm2);
  }

  private normalizeForComparison(text: string): string {
    return text
      .toLowerCase()
      .replace(/[0-9]+/g, 'N') // Replace numbers
      .replace(/0x[0-9a-f]+/gi, 'HEX') // Replace hex values
      .replace(/[^\w\s]/g, '') // Remove punctuation
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();
  }

  private levenshteinSimilarity(str1: string, str2: string): number {
    const distance = this.levenshteinDistance(str1, str2);
    const maxLength = Math.max(str1.length, str2.length);
    
    if (maxLength === 0) return 1.0;
    
    return 1 - distance / maxLength;
  }

  private levenshteinDistance(str1: string, str2: string): number {
    const m = str1.length;
    const n = str2.length;

    if (m === 0) return n;
    if (n === 0) return m;

    const dp: number[][] = Array(m + 1)
      .fill(null)
      .map(() => Array(n + 1).fill(0));

    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        if (str1[i - 1] === str2[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1];
        } else {
          dp[i][j] = Math.min(
            dp[i - 1][j] + 1,     // deletion
            dp[i][j - 1] + 1,     // insertion
            dp[i - 1][j - 1] + 1  // substitution
          );
        }
      }
    }

    return dp[m][n];
  }

  private calculateStackTraceSimilarity(
    stack1: any[],
    stack2: any[]
  ): number {
    // If both have no stack trace, consider them similar
    if (stack1.length === 0 && stack2.length === 0) {
      return 1.0;
    }

    // If only one has a stack trace, they're dissimilar
    if (stack1.length === 0 || stack2.length === 0) {
      return 0.0;
    }

    // Compare top frames (most relevant)
    const compareDepth = Math.min(5, stack1.length, stack2.length);
    let matchingFrames = 0;

    for (let i = 0; i < compareDepth; i++) {
      if (this.framesMatch(stack1[i], stack2[i])) {
        matchingFrames++;
      }
    }

    return matchingFrames / compareDepth;
  }

  private framesMatch(frame1: any, frame2: any): boolean {
    // Extract file names without paths
    const file1 = frame1.file.split(/[\/\\]/).pop() || frame1.file;
    const file2 = frame2.file.split(/[\/\\]/).pop() || frame2.file;

    // Files must match
    if (file1 !== file2) return false;

    // Functions should match if both are present
    if (frame1.function && frame2.function) {
      return frame1.function === frame2.function;
    }

    // If functions aren't available, just matching file is good enough
    return true;
  }

  private finalizeGroup(errors: NormalizedError[]): FailureGroup {
    const id = this.generateGroupId(errors);
    const label = this.generateLabel(errors);
    const representativeError = this.selectRepresentativeError(errors);
    const commonFingerprint = this.findCommonFingerprint(errors);

    return {
      id,
      label,
      errors,
      commonFingerprint,
      representativeError,
      count: errors.length,
    };
  }

  private generateGroupId(errors: NormalizedError[]): string {
    // Create a stable ID based on the group's characteristics
    const errorIds = errors.map(e => e.id).sort().join(',');
    return crypto
      .createHash('sha256')
      .update(errorIds)
      .digest('hex')
      .substring(0, 16);
  }

  private generateLabel(errors: NormalizedError[]): string {
    // Use the most common message pattern
    const representative = this.selectRepresentativeError(errors);
    const message = representative.message;

    // Extract key parts of the error message
    let label = message;

    // Truncate if too long
    if (label.length > 80) {
      label = label.substring(0, 77) + '...';
    }

    // Add context about the error type if available
    if (representative.stackTrace.length > 0) {
      const topFrame = representative.stackTrace[0];
      const fileName = topFrame.file.split(/[\/\\]/).pop() || topFrame.file;
      label = `${label} (in ${fileName})`;
    }

    // Add count if multiple errors
    if (errors.length > 1) {
      label = `[${errors.length}x] ${label}`;
    }

    return label;
  }

  private selectRepresentativeError(errors: NormalizedError[]): NormalizedError {
    // Select the most recent error as representative
    return errors.reduce((latest, current) => {
      return current.timestamp > latest.timestamp ? current : latest;
    });
  }

  private findCommonFingerprint(errors: NormalizedError[]): string {
    // If all errors have the same fingerprint, use it
    const fingerprints = new Set(errors.map(e => e.fingerprint));
    
    if (fingerprints.size === 1) {
      return errors[0].fingerprint;
    }

    // Otherwise, create a new fingerprint for the group
    const groupSignature = Array.from(fingerprints).sort().join('|');
    return crypto
      .createHash('sha256')
      .update(groupSignature)
      .digest('hex')
      .substring(0, 16);
  }
}
