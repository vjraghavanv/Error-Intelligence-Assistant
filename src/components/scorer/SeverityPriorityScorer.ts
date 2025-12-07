import {
  SeverityPriorityScorer,
  FailureGroup,
  Pattern,
  ScoringResult,
  Severity,
  Priority,
  ScoringFactor,
  ErrorLevel,
} from '../../types';

export class StandardSeverityPriorityScorer implements SeverityPriorityScorer {
  private confidenceThreshold: number;

  constructor(confidenceThreshold: number = 0.6) {
    this.confidenceThreshold = confidenceThreshold;
  }

  score(group: FailureGroup, patterns: Pattern[]): ScoringResult {
    // Calculate scoring factors
    const factors = this.calculateScoringFactors(group, patterns);

    // Determine severity based on factors
    const severity = this.assignSeverity(group, factors);

    // Determine if we have low confidence
    const needsManualReview = this.needsManualReview(group, factors);

    // Calculate priority based on severity and urgency
    const priority = this.assignPriority(severity, group, factors);

    return {
      severity,
      priority,
      factors,
      needsManualReview,
    };
  }

  private calculateScoringFactors(
    group: FailureGroup,
    patterns: Pattern[]
  ): ScoringFactor[] {
    const factors: ScoringFactor[] = [];

    // Frequency factor
    const frequencyScore = this.calculateFrequencyScore(group.count);
    factors.push({
      name: 'Frequency',
      value: frequencyScore,
      weight: 0.3,
      description: `Error occurred ${group.count} time(s)`,
    });

    // Error level factor
    const errorLevelScore = this.calculateErrorLevelScore(group);
    factors.push({
      name: 'Error Level',
      value: errorLevelScore,
      weight: 0.25,
      description: `Based on error severity levels in the group`,
    });

    // Pattern involvement factor
    const patternScore = this.calculatePatternScore(group, patterns);
    factors.push({
      name: 'Pattern Involvement',
      value: patternScore,
      weight: 0.2,
      description: `Involved in ${this.countPatternsForGroup(group, patterns)} pattern(s)`,
    });

    // Affected users factor (estimated)
    const affectedUsersScore = this.calculateAffectedUsersScore(group);
    factors.push({
      name: 'Affected Users',
      value: affectedUsersScore,
      weight: 0.15,
      description: `Estimated impact on users`,
    });

    // Criticality factor (based on component and context)
    const criticalityScore = this.calculateCriticalityScore(group);
    factors.push({
      name: 'Criticality',
      value: criticalityScore,
      weight: 0.1,
      description: `Based on affected components and context`,
    });

    return factors;
  }

  private calculateFrequencyScore(count: number): number {
    // Normalize frequency to 0-1 scale
    // 1 error = 0.1, 10 errors = 0.5, 50+ errors = 1.0
    if (count === 1) return 0.1;
    if (count <= 5) return 0.3;
    if (count <= 10) return 0.5;
    if (count <= 20) return 0.7;
    if (count <= 50) return 0.9;
    return 1.0;
  }

  private calculateErrorLevelScore(group: FailureGroup): number {
    // Count error levels in the group
    const levelCounts = new Map<ErrorLevel, number>();

    for (const error of group.errors) {
      const count = levelCounts.get(error.level) || 0;
      levelCounts.set(error.level, count + 1);
    }

    // Calculate weighted score based on error levels
    let totalScore = 0;
    let totalErrors = group.errors.length;

    for (const [level, count] of levelCounts.entries()) {
      const weight = count / totalErrors;
      const levelScore = this.getErrorLevelScore(level);
      totalScore += levelScore * weight;
    }

    return totalScore;
  }

  private getErrorLevelScore(level: ErrorLevel): number {
    switch (level) {
      case ErrorLevel.Fatal:
        return 1.0;
      case ErrorLevel.Error:
        return 0.7;
      case ErrorLevel.Warning:
        return 0.4;
      case ErrorLevel.Info:
        return 0.1;
      default:
        return 0.5;
    }
  }

  private calculatePatternScore(group: FailureGroup, patterns: Pattern[]): number {
    const patternCount = this.countPatternsForGroup(group, patterns);

    // More patterns = higher significance
    if (patternCount === 0) return 0.2;
    if (patternCount === 1) return 0.4;
    if (patternCount === 2) return 0.6;
    if (patternCount === 3) return 0.8;
    return 1.0;
  }

  private countPatternsForGroup(group: FailureGroup, patterns: Pattern[]): number {
    return patterns.filter(p => p.affectedGroups.includes(group.id)).length;
  }

  private calculateAffectedUsersScore(group: FailureGroup): number {
    // Try to estimate affected users from context
    const uniqueUsers = new Set<string>();

    for (const error of group.errors) {
      if (error.context.user) {
        uniqueUsers.add(error.context.user);
      }
    }

    // If we have user data, use it
    if (uniqueUsers.size > 0) {
      if (uniqueUsers.size === 1) return 0.3;
      if (uniqueUsers.size <= 5) return 0.5;
      if (uniqueUsers.size <= 10) return 0.7;
      if (uniqueUsers.size <= 50) return 0.9;
      return 1.0;
    }

    // Otherwise, estimate based on frequency
    // More errors likely means more users affected
    if (group.count === 1) return 0.2;
    if (group.count <= 5) return 0.4;
    if (group.count <= 20) return 0.6;
    return 0.8;
  }

  private calculateCriticalityScore(group: FailureGroup): number {
    const representative = group.representativeError;
    const message = representative.message.toLowerCase();

    // Check for critical keywords
    const criticalKeywords = [
      'payment',
      'transaction',
      'security',
      'authentication',
      'authorization',
      'data loss',
      'corruption',
      'crash',
      'fatal',
    ];

    const hasCriticalKeyword = criticalKeywords.some(keyword =>
      message.includes(keyword)
    );

    if (hasCriticalKeyword) return 0.9;

    // Check component criticality
    const component = representative.context.component?.toLowerCase() || '';
    const criticalComponents = [
      'payment',
      'auth',
      'database',
      'api',
      'core',
      'security',
    ];

    const hasCriticalComponent = criticalComponents.some(comp =>
      component.includes(comp)
    );

    if (hasCriticalComponent) return 0.7;

    // Default moderate criticality
    return 0.5;
  }

  private assignSeverity(_group: FailureGroup, factors: ScoringFactor[]): Severity {
    // Calculate weighted score
    const weightedScore = factors.reduce(
      (sum, factor) => sum + factor.value * factor.weight,
      0
    );

    // Map score to severity
    if (weightedScore >= 0.8) return Severity.Critical;
    if (weightedScore >= 0.6) return Severity.High;
    if (weightedScore >= 0.4) return Severity.Medium;
    return Severity.Low;
  }

  private needsManualReview(group: FailureGroup, _factors: ScoringFactor[]): boolean {
    // Calculate confidence based on available data
    let confidence = 1.0;

    // Reduce confidence if we have limited data
    if (group.count === 1) {
      confidence *= 0.7;
    }

    // Reduce confidence if we have no user data
    const hasUserData = group.errors.some(e => e.context.user);
    if (!hasUserData) {
      confidence *= 0.9;
    }

    // Reduce confidence if we have no component data
    const hasComponentData = group.errors.some(e => e.context.component);
    if (!hasComponentData) {
      confidence *= 0.9;
    }

    // Reduce confidence if error levels are all the same (less information)
    const uniqueLevels = new Set(group.errors.map(e => e.level));
    if (uniqueLevels.size === 1 && group.count > 1) {
      confidence *= 0.95;
    }

    return confidence < this.confidenceThreshold;
  }

  private assignPriority(
    severity: Severity,
    group: FailureGroup,
    factors: ScoringFactor[]
  ): Priority {
    // Base priority on severity
    let basePriority = this.severityToPriority(severity);

    // Adjust based on urgency factors
    const urgencyScore = this.calculateUrgencyScore(group, factors);

    // Upgrade priority if urgency is high
    if (urgencyScore >= 0.8 && basePriority !== Priority.P0) {
      basePriority = this.upgradePriority(basePriority);
    }

    // Downgrade priority if urgency is low
    if (urgencyScore <= 0.3 && basePriority !== Priority.P4) {
      basePriority = this.downgradePriority(basePriority);
    }

    return basePriority;
  }

  private severityToPriority(severity: Severity): Priority {
    switch (severity) {
      case Severity.Critical:
        return Priority.P0;
      case Severity.High:
        return Priority.P1;
      case Severity.Medium:
        return Priority.P2;
      case Severity.Low:
        return Priority.P3;
      default:
        return Priority.P3;
    }
  }

  private calculateUrgencyScore(group: FailureGroup, factors: ScoringFactor[]): number {
    // Urgency is based on:
    // 1. Recency (how recent are the errors)
    // 2. Frequency (how often they occur)
    // 3. Trend (are they increasing)

    const recencyScore = this.calculateRecencyScore(group);
    const frequencyFactor = factors.find(f => f.name === 'Frequency');
    const frequencyScore = frequencyFactor ? frequencyFactor.value : 0.5;

    // Weight recency more heavily for urgency
    return recencyScore * 0.6 + frequencyScore * 0.4;
  }

  private calculateRecencyScore(group: FailureGroup): number {
    // Find the most recent error
    const mostRecent = group.errors.reduce((latest, current) =>
      current.timestamp > latest.timestamp ? current : latest
    );

    const now = Date.now();
    const errorTime = mostRecent.timestamp.getTime();
    const ageMs = now - errorTime;

    // Convert age to score (more recent = higher score)
    const oneHour = 60 * 60 * 1000;
    const oneDay = 24 * oneHour;
    const oneWeek = 7 * oneDay;

    if (ageMs < oneHour) return 1.0;
    if (ageMs < 6 * oneHour) return 0.9;
    if (ageMs < oneDay) return 0.7;
    if (ageMs < 3 * oneDay) return 0.5;
    if (ageMs < oneWeek) return 0.3;
    return 0.1;
  }

  private upgradePriority(priority: Priority): Priority {
    switch (priority) {
      case Priority.P4:
        return Priority.P3;
      case Priority.P3:
        return Priority.P2;
      case Priority.P2:
        return Priority.P1;
      case Priority.P1:
        return Priority.P0;
      default:
        return priority;
    }
  }

  private downgradePriority(priority: Priority): Priority {
    switch (priority) {
      case Priority.P0:
        return Priority.P1;
      case Priority.P1:
        return Priority.P2;
      case Priority.P2:
        return Priority.P3;
      case Priority.P3:
        return Priority.P4;
      default:
        return priority;
    }
  }
}
