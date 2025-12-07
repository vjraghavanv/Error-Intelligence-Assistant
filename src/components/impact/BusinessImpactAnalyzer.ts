import {
  BusinessImpactAnalyzer,
  FailureGroup,
  ScoringResult,
  BusinessImpact,
  ImpactCategory,
  ImpactLevel,
  QuantitativeImpact,
  Severity,
} from '../../types';

export class StandardBusinessImpactAnalyzer implements BusinessImpactAnalyzer {
  private minDataThreshold: number;

  constructor(minDataThreshold: number = 0.5) {
    this.minDataThreshold = minDataThreshold;
  }

  analyze(group: FailureGroup, scoring: ScoringResult): BusinessImpact {
    // Check if we have sufficient data for impact assessment
    const dataQuality = this.assessDataQuality(group);

    if (dataQuality < this.minDataThreshold) {
      return this.generateUnknownImpact(group);
    }

    // Identify impact categories
    const categories = this.identifyImpactCategories(group, scoring);

    // Determine overall impact level
    const overallImpact = this.determineOverallImpact(scoring.severity, categories);

    // Generate quantitative estimates if data is available
    const quantitativeEstimate = this.generateQuantitativeEstimate(group, scoring);

    // Generate description
    const description = this.generateDescription(categories, overallImpact, group);

    return {
      categories,
      overallImpact,
      quantitativeEstimate,
      description,
      isUnknown: false,
    };
  }

  private assessDataQuality(group: FailureGroup): number {
    let quality = 0.5; // Base quality

    // Increase quality if we have user data
    const hasUserData = group.errors.some(e => e.context.user);
    if (hasUserData) {
      quality += 0.2;
    }

    // Increase quality if we have component data
    const hasComponentData = group.errors.some(e => e.context.component);
    if (hasComponentData) {
      quality += 0.15;
    }

    // Increase quality if we have environment data
    const hasEnvironmentData = group.errors.some(e => e.context.environment);
    if (hasEnvironmentData) {
      quality += 0.1;
    }

    // Increase quality if we have multiple errors (more data points)
    if (group.count >= 5) {
      quality += 0.05;
    }

    return Math.min(quality, 1.0);
  }

  private generateUnknownImpact(group: FailureGroup): BusinessImpact {
    return {
      categories: [],
      overallImpact: ImpactLevel.Minor,
      description: `Insufficient data to assess business impact for "${group.label}". More information needed about affected functionality and users.`,
      isUnknown: true,
    };
  }

  private identifyImpactCategories(
    group: FailureGroup,
    scoring: ScoringResult
  ): ImpactCategory[] {
    const categories = new Set<ImpactCategory>();

    // Analyze error messages and context for impact indicators
    for (const error of group.errors) {
      const message = error.message.toLowerCase();
      const component = error.context.component?.toLowerCase() || '';

      // Revenue impact indicators
      if (
        message.includes('payment') ||
        message.includes('transaction') ||
        message.includes('checkout') ||
        message.includes('purchase') ||
        message.includes('billing') ||
        component.includes('payment') ||
        component.includes('checkout')
      ) {
        categories.add(ImpactCategory.Revenue);
      }

      // User experience impact indicators
      if (
        message.includes('timeout') ||
        message.includes('slow') ||
        message.includes('loading') ||
        message.includes('ui') ||
        message.includes('display') ||
        message.includes('render') ||
        component.includes('ui') ||
        component.includes('frontend')
      ) {
        categories.add(ImpactCategory.UserExperience);
      }

      // Security impact indicators
      if (
        message.includes('security') ||
        message.includes('authentication') ||
        message.includes('authorization') ||
        message.includes('permission') ||
        message.includes('access denied') ||
        message.includes('unauthorized') ||
        message.includes('forbidden') ||
        component.includes('auth') ||
        component.includes('security')
      ) {
        categories.add(ImpactCategory.Security);
      }

      // Compliance impact indicators
      if (
        message.includes('compliance') ||
        message.includes('gdpr') ||
        message.includes('privacy') ||
        message.includes('audit') ||
        message.includes('regulation') ||
        component.includes('compliance') ||
        component.includes('audit')
      ) {
        categories.add(ImpactCategory.Compliance);
      }

      // Operational impact indicators
      if (
        message.includes('database') ||
        message.includes('connection') ||
        message.includes('service') ||
        message.includes('api') ||
        message.includes('integration') ||
        message.includes('deployment') ||
        component.includes('database') ||
        component.includes('api') ||
        component.includes('service')
      ) {
        categories.add(ImpactCategory.Operational);
      }
    }

    // If no specific categories identified, default to operational
    if (categories.size === 0) {
      categories.add(ImpactCategory.Operational);
    }

    // High severity errors likely affect user experience
    if (scoring.severity === Severity.Critical || scoring.severity === Severity.High) {
      categories.add(ImpactCategory.UserExperience);
    }

    return Array.from(categories);
  }

  private determineOverallImpact(
    severity: Severity,
    categories: ImpactCategory[]
  ): ImpactLevel {
    // Base impact on severity
    let baseImpact = this.severityToImpactLevel(severity);

    // Amplify impact if critical categories are affected
    const hasCriticalCategory =
      categories.includes(ImpactCategory.Revenue) ||
      categories.includes(ImpactCategory.Security) ||
      categories.includes(ImpactCategory.Compliance);

    if (hasCriticalCategory) {
      baseImpact = this.amplifyImpact(baseImpact);
    }

    // Amplify if multiple categories affected
    if (categories.length >= 3) {
      baseImpact = this.amplifyImpact(baseImpact);
    }

    return baseImpact;
  }

  private severityToImpactLevel(severity: Severity): ImpactLevel {
    switch (severity) {
      case Severity.Critical:
        return ImpactLevel.Severe;
      case Severity.High:
        return ImpactLevel.Significant;
      case Severity.Medium:
        return ImpactLevel.Moderate;
      case Severity.Low:
        return ImpactLevel.Minor;
      default:
        return ImpactLevel.Minor;
    }
  }

  private amplifyImpact(impact: ImpactLevel): ImpactLevel {
    switch (impact) {
      case ImpactLevel.Negligible:
        return ImpactLevel.Minor;
      case ImpactLevel.Minor:
        return ImpactLevel.Moderate;
      case ImpactLevel.Moderate:
        return ImpactLevel.Significant;
      case ImpactLevel.Significant:
        return ImpactLevel.Severe;
      case ImpactLevel.Severe:
        return ImpactLevel.Severe; // Already at max
      default:
        return impact;
    }
  }

  private generateQuantitativeEstimate(
    group: FailureGroup,
    _scoring: ScoringResult
  ): QuantitativeImpact | undefined {
    const estimate: QuantitativeImpact = {};

    // Try to estimate affected users
    const uniqueUsers = new Set<string>();
    for (const error of group.errors) {
      if (error.context.user) {
        uniqueUsers.add(error.context.user);
      }
    }

    if (uniqueUsers.size > 0) {
      estimate.affectedUsers = uniqueUsers.size;
    } else {
      // Estimate based on error frequency
      // Assume each error might represent a different user
      estimate.affectedUsers = Math.min(group.count, group.count * 0.7);
    }

    // Estimate revenue loss for revenue-impacting errors
    const hasRevenueImpact = group.errors.some(error => {
      const message = error.message.toLowerCase();
      return (
        message.includes('payment') ||
        message.includes('transaction') ||
        message.includes('checkout')
      );
    });

    if (hasRevenueImpact && estimate.affectedUsers) {
      // Rough estimate: assume average transaction value and conversion rate
      const avgTransactionValue = 50; // $50 average
      const conversionRate = 0.1; // 10% of affected users would have converted
      estimate.estimatedRevenueLoss =
        estimate.affectedUsers * avgTransactionValue * conversionRate;
    }

    // Estimate downtime based on error timestamps
    if (group.count >= 2) {
      const timestamps = group.errors.map(e => e.timestamp.getTime()).sort();
      const firstError = timestamps[0];
      const lastError = timestamps[timestamps.length - 1];
      const durationMs = lastError - firstError;
      estimate.downtime = Math.round(durationMs / (1000 * 60)); // Convert to minutes
    }

    // Only return estimate if we have at least one quantitative value
    if (Object.keys(estimate).length > 0) {
      return estimate;
    }

    return undefined;
  }

  private generateDescription(
    categories: ImpactCategory[],
    overallImpact: ImpactLevel,
    group: FailureGroup
  ): string {
    const categoryDescriptions = this.getCategoryDescriptions(categories, group);

    const impactDescription = this.getImpactLevelDescription(overallImpact);

    let description = `${impactDescription} impact on business operations. `;

    if (categoryDescriptions.length > 0) {
      description += `Affects: ${categoryDescriptions.join(', ')}.`;
    }

    return description;
  }

  private getCategoryDescriptions(
    categories: ImpactCategory[],
    group: FailureGroup
  ): string[] {
    const descriptions: string[] = [];

    for (const category of categories) {
      switch (category) {
        case ImpactCategory.Revenue:
          descriptions.push('revenue-generating operations');
          break;
        case ImpactCategory.UserExperience:
          descriptions.push(`user experience (${group.count} affected instances)`);
          break;
        case ImpactCategory.Security:
          descriptions.push('security and access control');
          break;
        case ImpactCategory.Compliance:
          descriptions.push('compliance and regulatory requirements');
          break;
        case ImpactCategory.Operational:
          descriptions.push('operational systems and services');
          break;
      }
    }

    return descriptions;
  }

  private getImpactLevelDescription(impact: ImpactLevel): string {
    switch (impact) {
      case ImpactLevel.Severe:
        return 'Severe';
      case ImpactLevel.Significant:
        return 'Significant';
      case ImpactLevel.Moderate:
        return 'Moderate';
      case ImpactLevel.Minor:
        return 'Minor';
      case ImpactLevel.Negligible:
        return 'Negligible';
      default:
        return 'Unknown';
    }
  }
}
