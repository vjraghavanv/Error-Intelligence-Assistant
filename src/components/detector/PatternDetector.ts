import * as crypto from 'crypto';
import {
  PatternDetector,
  FailureGroup,
  Pattern,
  PatternType,
  Evidence,
} from '../../types';

export class StandardPatternDetector implements PatternDetector {
  private temporalWindowMs: number;
  private componentThreshold: number;
  private environmentalThreshold: number;

  constructor(
    temporalWindowMs: number = 300000, // 5 minutes default
    componentThreshold: number = 0.5,
    environmentalThreshold: number = 0.5
  ) {
    this.temporalWindowMs = temporalWindowMs;
    this.componentThreshold = componentThreshold;
    this.environmentalThreshold = environmentalThreshold;
  }

  detectPatterns(groups: FailureGroup[]): Pattern[] {
    if (groups.length === 0) {
      return [];
    }

    const patterns: Pattern[] = [];

    // Detect temporal patterns
    patterns.push(...this.detectTemporalPatterns(groups));

    // Detect component patterns
    patterns.push(...this.detectComponentPatterns(groups));

    // Detect environmental patterns
    patterns.push(...this.detectEnvironmentalPatterns(groups));

    // Detect cascading patterns
    patterns.push(...this.detectCascadingPatterns(groups));

    // Rank patterns by significance
    return this.rankPatterns(patterns);
  }

  private detectTemporalPatterns(groups: FailureGroup[]): Pattern[] {
    const patterns: Pattern[] = [];

    // Collect all errors with timestamps
    const allErrors = groups.flatMap(group =>
      group.errors.map(error => ({
        error,
        groupId: group.id,
      }))
    );

    // Sort by timestamp
    allErrors.sort((a, b) => a.error.timestamp.getTime() - b.error.timestamp.getTime());

    // Find clusters of errors within the temporal window
    const clusters: typeof allErrors[] = [];
    let currentCluster: typeof allErrors = [];

    for (const item of allErrors) {
      if (currentCluster.length === 0) {
        currentCluster.push(item);
      } else {
        const lastTimestamp = currentCluster[currentCluster.length - 1].error.timestamp.getTime();
        const currentTimestamp = item.error.timestamp.getTime();

        if (currentTimestamp - lastTimestamp <= this.temporalWindowMs) {
          currentCluster.push(item);
        } else {
          if (currentCluster.length >= 3) {
            clusters.push([...currentCluster]);
          }
          currentCluster = [item];
        }
      }
    }

    // Don't forget the last cluster
    if (currentCluster.length >= 3) {
      clusters.push(currentCluster);
    }

    // Create patterns from clusters
    for (let i = 0; i < clusters.length; i++) {
      const cluster = clusters[i];
      const affectedGroupIds = [...new Set(cluster.map(item => item.groupId))];

      // Only create pattern if multiple groups are affected
      if (affectedGroupIds.length >= 2) {
        const startTime = cluster[0].error.timestamp;
        const endTime = cluster[cluster.length - 1].error.timestamp;
        const duration = endTime.getTime() - startTime.getTime();

        const evidence: Evidence[] = affectedGroupIds.map(groupId => {
          const groupErrors = cluster
            .filter(item => item.groupId === groupId)
            .map(item => item.error.id);

          return {
            groupId,
            errorIds: groupErrors,
            description: `${groupErrors.length} error(s) occurred between ${startTime.toISOString()} and ${endTime.toISOString()}`,
          };
        });

        patterns.push({
          id: this.generatePatternId('temporal', i),
          type: PatternType.Temporal,
          description: `Spike of ${cluster.length} errors across ${affectedGroupIds.length} groups within ${Math.round(duration / 1000)}s`,
          evidence,
          significance: this.calculateTemporalSignificance(cluster.length, affectedGroupIds.length),
          affectedGroups: affectedGroupIds,
        });
      }
    }

    return patterns;
  }

  private detectComponentPatterns(groups: FailureGroup[]): Pattern[] {
    const patterns: Pattern[] = [];

    // Group errors by component
    const componentMap = new Map<string, { groupId: string; errorIds: string[] }[]>();

    for (const group of groups) {
      for (const error of group.errors) {
        const component = error.context.component;
        if (component) {
          if (!componentMap.has(component)) {
            componentMap.set(component, []);
          }

          const existing = componentMap.get(component)!.find(item => item.groupId === group.id);
          if (existing) {
            existing.errorIds.push(error.id);
          } else {
            componentMap.get(component)!.push({
              groupId: group.id,
              errorIds: [error.id],
            });
          }
        }
      }
    }

    // Also check stack traces for common code paths
    const fileMap = new Map<string, { groupId: string; errorIds: string[] }[]>();

    for (const group of groups) {
      for (const error of group.errors) {
        if (error.stackTrace.length > 0) {
          const topFile = error.stackTrace[0].file;
          const fileName = topFile.split(/[\/\\]/).pop() || topFile;

          if (!fileMap.has(fileName)) {
            fileMap.set(fileName, []);
          }

          const existing = fileMap.get(fileName)!.find(item => item.groupId === group.id);
          if (existing) {
            existing.errorIds.push(error.id);
          } else {
            fileMap.get(fileName)!.push({
              groupId: group.id,
              errorIds: [error.id],
            });
          }
        }
      }
    }

    // Create patterns from components
    let patternIndex = 0;
    for (const [component, items] of componentMap.entries()) {
      const affectedGroups = [...new Set(items.map(item => item.groupId))];
      const totalErrors = items.reduce((sum, item) => sum + item.errorIds.length, 0);

      // Only create pattern if threshold is met
      const ratio = affectedGroups.length / groups.length;
      if (ratio >= this.componentThreshold) {
        const evidence: Evidence[] = items.map(item => ({
          groupId: item.groupId,
          errorIds: item.errorIds,
          description: `${item.errorIds.length} error(s) in component "${component}"`,
        }));

        patterns.push({
          id: this.generatePatternId('component', patternIndex++),
          type: PatternType.Component,
          description: `Component "${component}" affected ${affectedGroups.length} groups with ${totalErrors} total errors`,
          evidence,
          significance: this.calculateComponentSignificance(affectedGroups.length, groups.length, totalErrors),
          affectedGroups,
        });
      }
    }

    // Create patterns from common files
    for (const [fileName, items] of fileMap.entries()) {
      const affectedGroups = [...new Set(items.map(item => item.groupId))];
      const totalErrors = items.reduce((sum, item) => sum + item.errorIds.length, 0);

      const ratio = affectedGroups.length / groups.length;
      if (ratio >= this.componentThreshold) {
        const evidence: Evidence[] = items.map(item => ({
          groupId: item.groupId,
          errorIds: item.errorIds,
          description: `${item.errorIds.length} error(s) with stack trace in "${fileName}"`,
        }));

        patterns.push({
          id: this.generatePatternId('component', patternIndex++),
          type: PatternType.Component,
          description: `File "${fileName}" appears in ${affectedGroups.length} groups with ${totalErrors} total errors`,
          evidence,
          significance: this.calculateComponentSignificance(affectedGroups.length, groups.length, totalErrors),
          affectedGroups,
        });
      }
    }

    return patterns;
  }

  private detectEnvironmentalPatterns(groups: FailureGroup[]): Pattern[] {
    const patterns: Pattern[] = [];

    // Group errors by environment
    const environmentMap = new Map<string, { groupId: string; errorIds: string[] }[]>();

    for (const group of groups) {
      for (const error of group.errors) {
        const environment = error.context.environment;
        if (environment) {
          if (!environmentMap.has(environment)) {
            environmentMap.set(environment, []);
          }

          const existing = environmentMap.get(environment)!.find(item => item.groupId === group.id);
          if (existing) {
            existing.errorIds.push(error.id);
          } else {
            environmentMap.get(environment)!.push({
              groupId: group.id,
              errorIds: [error.id],
            });
          }
        }
      }
    }

    // Create patterns from environments
    let patternIndex = 0;
    for (const [environment, items] of environmentMap.entries()) {
      const affectedGroups = [...new Set(items.map(item => item.groupId))];
      const totalErrors = items.reduce((sum, item) => sum + item.errorIds.length, 0);

      const ratio = affectedGroups.length / groups.length;
      if (ratio >= this.environmentalThreshold) {
        const evidence: Evidence[] = items.map(item => ({
          groupId: item.groupId,
          errorIds: item.errorIds,
          description: `${item.errorIds.length} error(s) in environment "${environment}"`,
        }));

        patterns.push({
          id: this.generatePatternId('environmental', patternIndex++),
          type: PatternType.Environmental,
          description: `Environment "${environment}" affected ${affectedGroups.length} groups with ${totalErrors} total errors`,
          evidence,
          significance: this.calculateEnvironmentalSignificance(affectedGroups.length, groups.length, totalErrors),
          affectedGroups,
        });
      }
    }

    return patterns;
  }

  private detectCascadingPatterns(groups: FailureGroup[]): Pattern[] {
    const patterns: Pattern[] = [];

    // Look for patterns where one error might trigger others
    // This is indicated by temporal proximity and dependency relationships

    // Sort groups by earliest error timestamp
    const sortedGroups = [...groups].sort((a, b) => {
      const aTime = Math.min(...a.errors.map(e => e.timestamp.getTime()));
      const bTime = Math.min(...b.errors.map(e => e.timestamp.getTime()));
      return aTime - bTime;
    });

    // Look for cascading failures (errors that happen shortly after others)
    for (let i = 0; i < sortedGroups.length - 1; i++) {
      const primaryGroup = sortedGroups[i];
      const primaryTime = Math.min(...primaryGroup.errors.map(e => e.timestamp.getTime()));

      const cascadedGroups: FailureGroup[] = [];

      for (let j = i + 1; j < sortedGroups.length; j++) {
        const secondaryGroup = sortedGroups[j];
        const secondaryTime = Math.min(...secondaryGroup.errors.map(e => e.timestamp.getTime()));

        // Check if secondary errors happened shortly after primary
        if (secondaryTime - primaryTime <= this.temporalWindowMs) {
          cascadedGroups.push(secondaryGroup);
        } else {
          break; // No more cascaded errors for this primary
        }
      }

      // Create pattern if we found cascading failures
      if (cascadedGroups.length >= 2) {
        const affectedGroups = [primaryGroup.id, ...cascadedGroups.map(g => g.id)];
        const totalErrors = primaryGroup.count + cascadedGroups.reduce((sum, g) => sum + g.count, 0);

        const evidence: Evidence[] = [
          {
            groupId: primaryGroup.id,
            errorIds: primaryGroup.errors.map(e => e.id),
            description: `Primary failure: ${primaryGroup.label}`,
          },
          ...cascadedGroups.map(group => ({
            groupId: group.id,
            errorIds: group.errors.map(e => e.id),
            description: `Cascaded failure: ${group.label}`,
          })),
        ];

        patterns.push({
          id: this.generatePatternId('cascading', i),
          type: PatternType.Cascading,
          description: `Potential cascading failure: ${primaryGroup.label} may have triggered ${cascadedGroups.length} subsequent failures`,
          evidence,
          significance: this.calculateCascadingSignificance(cascadedGroups.length, totalErrors),
          affectedGroups,
        });
      }
    }

    return patterns;
  }

  private calculateTemporalSignificance(errorCount: number, groupCount: number): number {
    // Higher significance for more errors and more groups affected
    const errorScore = Math.min(errorCount / 10, 1.0); // Normalize to 0-1
    const groupScore = Math.min(groupCount / 5, 1.0); // Normalize to 0-1
    return (errorScore * 0.6 + groupScore * 0.4);
  }

  private calculateComponentSignificance(
    affectedGroups: number,
    totalGroups: number,
    errorCount: number
  ): number {
    const coverageScore = affectedGroups / totalGroups;
    const volumeScore = Math.min(errorCount / 20, 1.0);
    return (coverageScore * 0.7 + volumeScore * 0.3);
  }

  private calculateEnvironmentalSignificance(
    affectedGroups: number,
    totalGroups: number,
    errorCount: number
  ): number {
    const coverageScore = affectedGroups / totalGroups;
    const volumeScore = Math.min(errorCount / 20, 1.0);
    return (coverageScore * 0.7 + volumeScore * 0.3);
  }

  private calculateCascadingSignificance(cascadedCount: number, totalErrors: number): number {
    const cascadeScore = Math.min(cascadedCount / 5, 1.0);
    const volumeScore = Math.min(totalErrors / 30, 1.0);
    return (cascadeScore * 0.6 + volumeScore * 0.4);
  }

  private rankPatterns(patterns: Pattern[]): Pattern[] {
    // Sort by significance (descending)
    return patterns.sort((a, b) => b.significance - a.significance);
  }

  private generatePatternId(type: string, index: number): string {
    const timestamp = Date.now();
    const data = `${type}-${index}-${timestamp}`;
    return crypto
      .createHash('sha256')
      .update(data)
      .digest('hex')
      .substring(0, 16);
  }
}
