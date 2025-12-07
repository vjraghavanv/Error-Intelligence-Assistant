import {
  WeightageCalculator,
  FailureGroup,
  ScoringResult,
  BusinessImpact,
  WeightageScore,
  WeightageComponent,
  WeightageConfig,
  Severity,
  ImpactLevel,
} from '../../types';

export class StandardWeightageCalculator implements WeightageCalculator {
  private config: WeightageConfig;

  constructor(config?: Partial<WeightageConfig>) {
    // Default weights
    this.config = {
      severityWeight: config?.severityWeight ?? 0.35,
      frequencyWeight: config?.frequencyWeight ?? 0.25,
      impactWeight: config?.impactWeight ?? 0.30,
      recencyWeight: config?.recencyWeight ?? 0.10,
    };

    // Validate weights sum to 1.0
    const totalWeight =
      this.config.severityWeight +
      this.config.frequencyWeight +
      this.config.impactWeight +
      this.config.recencyWeight;

    if (Math.abs(totalWeight - 1.0) > 0.01) {
      throw new Error(
        `Weightage config weights must sum to 1.0, got ${totalWeight}`
      );
    }
  }

  calculate(
    group: FailureGroup,
    scoring: ScoringResult,
    impact: BusinessImpact
  ): WeightageScore {
    // Calculate individual component scores
    const severityScore = this.calculateSeverityScore(scoring.severity);
    const frequencyScore = this.calculateFrequencyScore(group.count);
    const impactScore = this.calculateImpactScore(impact);
    const recencyScore = this.calculateRecencyScore(group);

    // Create components array
    const components: WeightageComponent[] = [
      {
        name: 'Severity',
        value: severityScore,
        weight: this.config.severityWeight,
        contribution: severityScore * this.config.severityWeight * 100,
      },
      {
        name: 'Frequency',
        value: frequencyScore,
        weight: this.config.frequencyWeight,
        contribution: frequencyScore * this.config.frequencyWeight * 100,
      },
      {
        name: 'Business Impact',
        value: impactScore,
        weight: this.config.impactWeight,
        contribution: impactScore * this.config.impactWeight * 100,
      },
      {
        name: 'Recency',
        value: recencyScore,
        weight: this.config.recencyWeight,
        contribution: recencyScore * this.config.recencyWeight * 100,
      },
    ];

    // Calculate total weighted score (0-100)
    const total = components.reduce((sum, comp) => sum + comp.contribution, 0);

    return {
      total: Math.round(total * 100) / 100, // Round to 2 decimal places
      components,
    };
  }

  private calculateSeverityScore(severity: Severity): number {
    // Map severity to 0-1 scale
    switch (severity) {
      case Severity.Critical:
        return 1.0;
      case Severity.High:
        return 0.75;
      case Severity.Medium:
        return 0.5;
      case Severity.Low:
        return 0.25;
      default:
        return 0.5;
    }
  }

  private calculateFrequencyScore(count: number): number {
    // Logarithmic scale for frequency
    // 1 error = 0.1, 10 errors = 0.5, 100 errors = 0.8, 1000+ errors = 1.0
    if (count === 1) return 0.1;
    if (count <= 2) return 0.2;
    if (count <= 5) return 0.35;
    if (count <= 10) return 0.5;
    if (count <= 20) return 0.6;
    if (count <= 50) return 0.75;
    if (count <= 100) return 0.85;
    if (count <= 500) return 0.95;
    return 1.0;
  }

  private calculateImpactScore(impact: BusinessImpact): number {
    // If impact is unknown, use a moderate default
    if (impact.isUnknown) {
      return 0.4;
    }

    // Base score on impact level
    let score = this.impactLevelToScore(impact.overallImpact);

    // Boost score based on number of impact categories
    const categoryBoost = Math.min(impact.categories.length * 0.05, 0.15);
    score = Math.min(score + categoryBoost, 1.0);

    // Boost score if we have quantitative estimates
    if (impact.quantitativeEstimate) {
      const hasQuantitative =
        impact.quantitativeEstimate.affectedUsers !== undefined ||
        impact.quantitativeEstimate.estimatedRevenueLoss !== undefined ||
        impact.quantitativeEstimate.downtime !== undefined;

      if (hasQuantitative) {
        score = Math.min(score + 0.05, 1.0);
      }
    }

    return score;
  }

  private impactLevelToScore(level: ImpactLevel): number {
    switch (level) {
      case ImpactLevel.Severe:
        return 1.0;
      case ImpactLevel.Significant:
        return 0.75;
      case ImpactLevel.Moderate:
        return 0.5;
      case ImpactLevel.Minor:
        return 0.25;
      case ImpactLevel.Negligible:
        return 0.1;
      default:
        return 0.5;
    }
  }

  private calculateRecencyScore(group: FailureGroup): number {
    // Find the most recent error in the group
    const mostRecent = group.errors.reduce((latest, current) =>
      current.timestamp > latest.timestamp ? current : latest
    );

    const now = Date.now();
    const errorTime = mostRecent.timestamp.getTime();
    const ageMs = now - errorTime;

    // Convert age to score (more recent = higher score)
    const oneMinute = 60 * 1000;
    const oneHour = 60 * oneMinute;
    const oneDay = 24 * oneHour;
    const oneWeek = 7 * oneDay;
    const oneMonth = 30 * oneDay;

    // Exponential decay for recency
    if (ageMs < oneMinute) return 1.0;
    if (ageMs < 5 * oneMinute) return 0.95;
    if (ageMs < 15 * oneMinute) return 0.9;
    if (ageMs < oneHour) return 0.85;
    if (ageMs < 6 * oneHour) return 0.75;
    if (ageMs < 12 * oneHour) return 0.65;
    if (ageMs < oneDay) return 0.55;
    if (ageMs < 2 * oneDay) return 0.45;
    if (ageMs < 3 * oneDay) return 0.35;
    if (ageMs < oneWeek) return 0.25;
    if (ageMs < 2 * oneWeek) return 0.15;
    if (ageMs < oneMonth) return 0.1;
    return 0.05;
  }

  // Utility method to get the current configuration
  getConfig(): WeightageConfig {
    return { ...this.config };
  }

  // Utility method to update configuration
  updateConfig(newConfig: Partial<WeightageConfig>): void {
    this.config = {
      severityWeight: newConfig.severityWeight ?? this.config.severityWeight,
      frequencyWeight: newConfig.frequencyWeight ?? this.config.frequencyWeight,
      impactWeight: newConfig.impactWeight ?? this.config.impactWeight,
      recencyWeight: newConfig.recencyWeight ?? this.config.recencyWeight,
    };

    // Validate weights sum to 1.0
    const totalWeight =
      this.config.severityWeight +
      this.config.frequencyWeight +
      this.config.impactWeight +
      this.config.recencyWeight;

    if (Math.abs(totalWeight - 1.0) > 0.01) {
      throw new Error(
        `Weightage config weights must sum to 1.0, got ${totalWeight}`
      );
    }
  }
}
