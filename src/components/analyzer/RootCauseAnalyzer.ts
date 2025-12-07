import * as crypto from 'crypto';
import {
  RootCauseAnalyzer,
  FailureGroup,
  Pattern,
  RootCause,
  PatternType,
} from '../../types';

export class StandardRootCauseAnalyzer implements RootCauseAnalyzer {
  private minConfidenceThreshold: number;

  constructor(
    minConfidenceThreshold: number = 0.3
  ) {
    this.minConfidenceThreshold = minConfidenceThreshold;
  }

  analyze(groups: FailureGroup[], patterns: Pattern[]): RootCause[] {
    if (groups.length === 0) {
      return [];
    }

    // Check if we have insufficient data
    if (this.hasInsufficientData(groups, patterns)) {
      return this.generateUncertaintyIndicator(groups);
    }

    const rootCauses: RootCause[] = [];

    // Generate hypotheses from patterns
    rootCauses.push(...this.generateHypothesesFromPatterns(patterns, groups));

    // Generate hypotheses from failure groups
    rootCauses.push(...this.generateHypothesesFromGroups(groups, patterns));

    // Filter out low-confidence hypotheses
    const filteredCauses = rootCauses.filter(
      rc => rc.confidence >= this.minConfidenceThreshold
    );

    // Rank by confidence
    return this.rankByConfidence(filteredCauses);
  }

  private hasInsufficientData(groups: FailureGroup[], patterns: Pattern[]): boolean {
    // Insufficient if only one error total
    const totalErrors = groups.reduce((sum, g) => sum + g.count, 0);
    if (totalErrors === 1) {
      return true;
    }

    // Insufficient if no patterns and only one group
    if (patterns.length === 0 && groups.length === 1) {
      return true;
    }

    return false;
  }

  private generateUncertaintyIndicator(groups: FailureGroup[]): RootCause[] {
    // Return a single root cause indicating uncertainty
    return [
      {
        id: this.generateId('uncertainty', 0),
        hypothesis: 'Insufficient data to determine root cause',
        confidence: 0.0,
        evidence: [],
        affectedGroups: groups.map(g => g.id),
        suggestedActions: [
          'Collect more error samples',
          'Enable detailed logging',
          'Monitor for recurring patterns',
        ],
      },
    ];
  }

  private generateHypothesesFromPatterns(
    patterns: Pattern[],
    groups: FailureGroup[]
  ): RootCause[] {
    const rootCauses: RootCause[] = [];

    for (const pattern of patterns) {
      switch (pattern.type) {
        case PatternType.Temporal:
          rootCauses.push(...this.analyzeTemporalPattern(pattern, groups));
          break;
        case PatternType.Component:
          rootCauses.push(...this.analyzeComponentPattern(pattern, groups));
          break;
        case PatternType.Environmental:
          rootCauses.push(...this.analyzeEnvironmentalPattern(pattern, groups));
          break;
        case PatternType.Cascading:
          rootCauses.push(...this.analyzeCascadingPattern(pattern, groups));
          break;
      }
    }

    return rootCauses;
  }

  private analyzeTemporalPattern(pattern: Pattern, _groups: FailureGroup[]): RootCause[] {
    const rootCauses: RootCause[] = [];

    // Temporal patterns suggest external events or resource issues
    const affectedGroupCount = pattern.affectedGroups.length;
    const totalErrorCount = pattern.evidence.reduce(
      (sum, e) => sum + e.errorIds.length,
      0
    );

    // High concentration of errors suggests a deployment or infrastructure issue
    if (affectedGroupCount >= 3 && totalErrorCount >= 10) {
      rootCauses.push({
        id: this.generateId('temporal-deployment', 0),
        hypothesis: 'Recent deployment or configuration change caused multiple failures',
        confidence: Math.min(0.7 + (affectedGroupCount * 0.05), 0.95),
        evidence: pattern.evidence,
        affectedGroups: pattern.affectedGroups,
        suggestedActions: [
          'Review recent deployments and rollback if necessary',
          'Check configuration changes',
          'Verify infrastructure changes',
        ],
      });
    }

    // Moderate concentration suggests resource exhaustion
    if (affectedGroupCount >= 2 && totalErrorCount >= 5) {
      rootCauses.push({
        id: this.generateId('temporal-resource', 0),
        hypothesis: 'Resource exhaustion or capacity issue during spike',
        confidence: Math.min(0.5 + (totalErrorCount * 0.02), 0.85),
        evidence: pattern.evidence,
        affectedGroups: pattern.affectedGroups,
        suggestedActions: [
          'Check system resource utilization (CPU, memory, disk)',
          'Review connection pool limits',
          'Analyze traffic patterns during the spike',
        ],
      });
    }

    return rootCauses;
  }

  private analyzeComponentPattern(pattern: Pattern, _groups: FailureGroup[]): RootCause[] {
    const rootCauses: RootCause[] = [];

    // Extract component name from pattern description
    const componentMatch = pattern.description.match(/(?:Component|File)\s+"([^"]+)"/);
    const componentName = componentMatch ? componentMatch[1] : 'unknown component';

    const affectedGroupCount = pattern.affectedGroups.length;
    const totalErrorCount = pattern.evidence.reduce(
      (sum, e) => sum + e.errorIds.length,
      0
    );

    // Component affecting many groups suggests a bug in that component
    if (affectedGroupCount >= 2) {
      rootCauses.push({
        id: this.generateId('component-bug', 0),
        hypothesis: `Bug or issue in ${componentName}`,
        confidence: Math.min(0.6 + (affectedGroupCount * 0.1), 0.9),
        evidence: pattern.evidence,
        affectedGroups: pattern.affectedGroups,
        suggestedActions: [
          `Review recent changes to ${componentName}`,
          `Add error handling in ${componentName}`,
          `Check for edge cases in ${componentName}`,
        ],
      });
    }

    // High error count in one component suggests dependency issue
    if (totalErrorCount >= 10) {
      rootCauses.push({
        id: this.generateId('component-dependency', 0),
        hypothesis: `Dependency or integration issue with ${componentName}`,
        confidence: Math.min(0.5 + (totalErrorCount * 0.02), 0.85),
        evidence: pattern.evidence,
        affectedGroups: pattern.affectedGroups,
        suggestedActions: [
          `Verify external dependencies for ${componentName}`,
          `Check API contracts and versions`,
          `Review integration tests`,
        ],
      });
    }

    return rootCauses;
  }

  private analyzeEnvironmentalPattern(pattern: Pattern, _groups: FailureGroup[]): RootCause[] {
    const rootCauses: RootCause[] = [];

    // Extract environment name from pattern description
    const envMatch = pattern.description.match(/Environment\s+"([^"]+)"/);
    const environmentName = envMatch ? envMatch[1] : 'unknown environment';

    const affectedGroupCount = pattern.affectedGroups.length;

    // Environment-specific failures suggest configuration issues
    if (affectedGroupCount >= 2) {
      rootCauses.push({
        id: this.generateId('env-config', 0),
        hypothesis: `Configuration issue specific to ${environmentName} environment`,
        confidence: Math.min(0.65 + (affectedGroupCount * 0.08), 0.9),
        evidence: pattern.evidence,
        affectedGroups: pattern.affectedGroups,
        suggestedActions: [
          `Review ${environmentName} environment configuration`,
          `Compare with working environments`,
          `Check environment variables and secrets`,
        ],
      });
    }

    // Could also be infrastructure issue
    rootCauses.push({
      id: this.generateId('env-infrastructure', 0),
      hypothesis: `Infrastructure issue in ${environmentName} environment`,
      confidence: Math.min(0.5 + (affectedGroupCount * 0.06), 0.8),
      evidence: pattern.evidence,
      affectedGroups: pattern.affectedGroups,
      suggestedActions: [
        `Check ${environmentName} infrastructure health`,
        `Verify network connectivity`,
        `Review resource allocation`,
      ],
    });

    return rootCauses;
  }

  private analyzeCascadingPattern(pattern: Pattern, _groups: FailureGroup[]): RootCause[] {
    const rootCauses: RootCause[] = [];

    // Cascading patterns suggest the first failure is the root cause
    const cascadedCount = pattern.evidence.length - 1;

    if (cascadedCount >= 2) {
      rootCauses.push({
        id: this.generateId('cascading-primary', 0),
        hypothesis: `Primary failure triggered ${cascadedCount} cascading failures`,
        confidence: Math.min(0.7 + (cascadedCount * 0.05), 0.95),
        evidence: pattern.evidence,
        affectedGroups: pattern.affectedGroups,
        suggestedActions: [
          'Focus on resolving the primary failure first',
          'Implement circuit breakers to prevent cascading',
          'Add retry logic with exponential backoff',
          'Improve error isolation between components',
        ],
      });
    }

    return rootCauses;
  }

  private generateHypothesesFromGroups(
    groups: FailureGroup[],
    patterns: Pattern[]
  ): RootCause[] {
    const rootCauses: RootCause[] = [];

    // Analyze groups that aren't covered by patterns
    const groupsInPatterns = new Set(patterns.flatMap(p => p.affectedGroups));

    for (const group of groups) {
      if (!groupsInPatterns.has(group.id)) {
        // This group has no pattern - generate hypothesis from the group itself
        const hypothesis = this.generateHypothesisFromGroup(group);
        if (hypothesis) {
          rootCauses.push(hypothesis);
        }
      }
    }

    // Analyze high-frequency groups
    for (const group of groups) {
      if (group.count >= 10) {
        rootCauses.push({
          id: this.generateId('high-frequency', group.id),
          hypothesis: `High frequency of "${group.label}" suggests systematic issue`,
          confidence: Math.min(0.5 + (group.count * 0.02), 0.85),
          evidence: [
            {
              groupId: group.id,
              errorIds: group.errors.map(e => e.id),
              description: `${group.count} occurrences of this error`,
            },
          ],
          affectedGroups: [group.id],
          suggestedActions: [
            'Investigate the root cause of this specific error',
            'Add monitoring and alerting',
            'Consider implementing a fix or workaround',
          ],
        });
      }
    }

    return rootCauses;
  }

  private generateHypothesisFromGroup(group: FailureGroup): RootCause | null {
    const representative = group.representativeError;

    // Analyze error message for clues
    const message = representative.message.toLowerCase();

    // Common error patterns
    if (message.includes('timeout') || message.includes('timed out')) {
      return {
        id: this.generateId('timeout', group.id),
        hypothesis: 'Timeout issue - service or resource not responding',
        confidence: 0.6,
        evidence: [
          {
            groupId: group.id,
            errorIds: group.errors.map(e => e.id),
            description: 'Timeout errors detected',
          },
        ],
        affectedGroups: [group.id],
        suggestedActions: [
          'Increase timeout values if appropriate',
          'Investigate slow service or database queries',
          'Check network latency',
        ],
      };
    }

    if (message.includes('connection') || message.includes('connect')) {
      return {
        id: this.generateId('connection', group.id),
        hypothesis: 'Connection issue - unable to establish connection',
        confidence: 0.6,
        evidence: [
          {
            groupId: group.id,
            errorIds: group.errors.map(e => e.id),
            description: 'Connection errors detected',
          },
        ],
        affectedGroups: [group.id],
        suggestedActions: [
          'Verify service availability',
          'Check network configuration',
          'Review connection pool settings',
        ],
      };
    }

    if (message.includes('null') || message.includes('undefined')) {
      return {
        id: this.generateId('null-reference', group.id),
        hypothesis: 'Null reference or undefined value',
        confidence: 0.65,
        evidence: [
          {
            groupId: group.id,
            errorIds: group.errors.map(e => e.id),
            description: 'Null/undefined errors detected',
          },
        ],
        affectedGroups: [group.id],
        suggestedActions: [
          'Add null checks and validation',
          'Review data initialization',
          'Check for missing required fields',
        ],
      };
    }

    if (message.includes('permission') || message.includes('unauthorized') || message.includes('forbidden')) {
      return {
        id: this.generateId('permission', group.id),
        hypothesis: 'Permission or authorization issue',
        confidence: 0.7,
        evidence: [
          {
            groupId: group.id,
            errorIds: group.errors.map(e => e.id),
            description: 'Permission/authorization errors detected',
          },
        ],
        affectedGroups: [group.id],
        suggestedActions: [
          'Review access control configuration',
          'Verify user permissions',
          'Check authentication tokens',
        ],
      };
    }

    if (message.includes('memory') || message.includes('out of memory')) {
      return {
        id: this.generateId('memory', group.id),
        hypothesis: 'Memory exhaustion or leak',
        confidence: 0.75,
        evidence: [
          {
            groupId: group.id,
            errorIds: group.errors.map(e => e.id),
            description: 'Memory-related errors detected',
          },
        ],
        affectedGroups: [group.id],
        suggestedActions: [
          'Analyze memory usage patterns',
          'Check for memory leaks',
          'Increase memory allocation if needed',
        ],
      };
    }

    // Generic hypothesis for uncategorized errors
    if (group.count >= 3) {
      return {
        id: this.generateId('generic', group.id),
        hypothesis: `Recurring error: ${group.label}`,
        confidence: 0.4,
        evidence: [
          {
            groupId: group.id,
            errorIds: group.errors.map(e => e.id),
            description: `${group.count} occurrences of this error`,
          },
        ],
        affectedGroups: [group.id],
        suggestedActions: [
          'Investigate error details',
          'Review stack traces',
          'Check for related issues',
        ],
      };
    }

    return null;
  }

  private rankByConfidence(rootCauses: RootCause[]): RootCause[] {
    return rootCauses.sort((a, b) => b.confidence - a.confidence);
  }

  private generateId(type: string, index: number | string): string {
    const timestamp = Date.now();
    const data = `${type}-${index}-${timestamp}`;
    return crypto
      .createHash('sha256')
      .update(data)
      .digest('hex')
      .substring(0, 16);
  }
}
