import {
  SummaryGenerator,
  AnalysisResult,
  ExecutiveSummary,
  DetailView,
  OverviewMetrics,
  IssueHighlight,
  TrendAnalysis,
  ErrorDetail,
  Severity,
} from '../../types';

export class StandardSummaryGenerator implements SummaryGenerator {
  private maxTopIssues: number;

  constructor(maxTopIssues: number = 10) {
    this.maxTopIssues = maxTopIssues;
  }

  generateExecutiveSummary(analysis: AnalysisResult): ExecutiveSummary {
    // Calculate overview metrics
    const overview = this.calculateOverviewMetrics(analysis);

    // Generate top issues list
    const topIssues = this.generateTopIssues(analysis);

    // Generate trend analysis (placeholder for now, would need historical data)
    const trends = this.generateTrendAnalysis(analysis);

    // Generate actionable recommendations
    const recommendations = this.generateRecommendations(analysis);

    return {
      overview,
      topIssues,
      trends,
      recommendations,
      generatedAt: new Date(),
    };
  }

  generateDetailView(groupId: string, analysis: AnalysisResult): DetailView {
    // Find the group
    const group = analysis.groups.find(g => g.id === groupId);
    if (!group) {
      throw new Error(`Group with ID ${groupId} not found`);
    }

    // Get scoring, impact, and weightage for this group
    const scoring = analysis.scorings.get(groupId);
    const impact = analysis.impacts.get(groupId);
    const weightage = analysis.weightages.get(groupId);

    if (!scoring || !impact || !weightage) {
      throw new Error(`Complete analysis data not found for group ${groupId}`);
    }

    // Find related patterns
    const relatedPatterns = analysis.patterns.filter(p =>
      p.affectedGroups.includes(groupId)
    );

    // Find related root causes
    const relatedRootCauses = analysis.rootCauses.filter(rc =>
      rc.affectedGroups.includes(groupId)
    );

    // Generate error details with highlighting
    const errorDetails = this.generateErrorDetails(group.errors);

    return {
      group,
      scoring,
      impact,
      weightage,
      relatedPatterns,
      relatedRootCauses,
      errorDetails,
    };
  }

  private calculateOverviewMetrics(analysis: AnalysisResult): OverviewMetrics {
    const totalErrors = analysis.groups.reduce((sum, g) => sum + g.count, 0);
    const totalGroups = analysis.groups.length;

    // Count critical issues (Critical or High severity)
    let criticalIssues = 0;
    for (const group of analysis.groups) {
      const scoring = analysis.scorings.get(group.id);
      if (
        scoring &&
        (scoring.severity === Severity.Critical || scoring.severity === Severity.High)
      ) {
        criticalIssues++;
      }
    }

    // Calculate average weightage
    let totalWeightage = 0;
    let weightageCount = 0;
    for (const [_groupId, weightage] of analysis.weightages.entries()) {
      totalWeightage += weightage.total;
      weightageCount++;
    }
    const averageWeightage = weightageCount > 0 ? totalWeightage / weightageCount : 0;

    return {
      totalErrors,
      totalGroups,
      criticalIssues,
      averageWeightage: Math.round(averageWeightage * 100) / 100,
    };
  }

  private generateTopIssues(analysis: AnalysisResult): IssueHighlight[] {
    const issues: IssueHighlight[] = [];

    // Create issue highlights for each group
    for (const group of analysis.groups) {
      const scoring = analysis.scorings.get(group.id);
      const impact = analysis.impacts.get(group.id);
      const weightage = analysis.weightages.get(group.id);

      if (!scoring || !impact || !weightage) {
        continue;
      }

      issues.push({
        groupId: group.id,
        label: group.label,
        severity: scoring.severity,
        priority: scoring.priority,
        weightage: weightage.total,
        impact: impact.description,
        summary: this.generateIssueSummary(group, scoring, impact),
      });
    }

    // Sort by weightage (descending) and take top N
    issues.sort((a, b) => b.weightage - a.weightage);

    // Ensure critical issues are included
    const criticalIssues = issues.filter(
      i => i.severity === Severity.Critical || i.severity === Severity.High
    );
    const otherIssues = issues.filter(
      i => i.severity !== Severity.Critical && i.severity !== Severity.High
    );

    // Take all critical issues plus fill remaining slots with other issues
    const topIssues = [
      ...criticalIssues.slice(0, this.maxTopIssues),
      ...otherIssues.slice(0, Math.max(0, this.maxTopIssues - criticalIssues.length)),
    ];

    return topIssues.slice(0, this.maxTopIssues);
  }

  private generateIssueSummary(group: any, scoring: any, impact: any): string {
    const parts: string[] = [];

    // Add frequency info
    parts.push(`${group.count} occurrence${group.count !== 1 ? 's' : ''}`);

    // Add severity
    parts.push(`${scoring.severity} severity`);

    // Add priority
    parts.push(`${scoring.priority} priority`);

    // Add impact categories if available
    if (impact.categories && impact.categories.length > 0) {
      const categories = impact.categories.slice(0, 2).join(', ');
      parts.push(`affects ${categories}`);
    }

    return parts.join(' • ');
  }

  private generateTrendAnalysis(_analysis: AnalysisResult): TrendAnalysis[] {
    // Placeholder for trend analysis
    // In a real implementation, this would compare current data with historical data
    const trends: TrendAnalysis[] = [];

    // For now, return empty array
    // Future enhancement: compare with previous analysis runs
    return trends;
  }

  private generateRecommendations(analysis: AnalysisResult): string[] {
    const recommendations: string[] = [];

    // Get top root causes by confidence
    const topRootCauses = [...analysis.rootCauses]
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 5);

    // Add recommendations from top root causes
    for (const rootCause of topRootCauses) {
      if (rootCause.suggestedActions && rootCause.suggestedActions.length > 0) {
        // Add the first suggested action from each root cause
        recommendations.push(
          `${rootCause.hypothesis}: ${rootCause.suggestedActions[0]}`
        );
      }
    }

    // Add general recommendations based on patterns
    const hasTemporalPatterns = analysis.patterns.some(
      p => p.type === 'temporal'
    );
    if (hasTemporalPatterns) {
      recommendations.push(
        'Review recent deployments and configuration changes for temporal error spikes'
      );
    }

    const hasComponentPatterns = analysis.patterns.some(
      p => p.type === 'component'
    );
    if (hasComponentPatterns) {
      recommendations.push(
        'Focus testing and code review on components with high error rates'
      );
    }

    const hasEnvironmentalPatterns = analysis.patterns.some(
      p => p.type === 'environmental'
    );
    if (hasEnvironmentalPatterns) {
      recommendations.push(
        'Audit environment-specific configurations and infrastructure'
      );
    }

    // Add recommendation for critical issues
    const overview = this.calculateOverviewMetrics(analysis);
    if (overview.criticalIssues > 0) {
      recommendations.push(
        `Prioritize resolution of ${overview.criticalIssues} critical issue${
          overview.criticalIssues !== 1 ? 's' : ''
        }`
      );
    }

    // Add recommendation for high-frequency errors
    const highFrequencyGroups = analysis.groups.filter(g => g.count >= 10);
    if (highFrequencyGroups.length > 0) {
      recommendations.push(
        `Investigate ${highFrequencyGroups.length} high-frequency error group${
          highFrequencyGroups.length !== 1 ? 's' : ''
        } for systematic issues`
      );
    }

    // Limit to reasonable number of recommendations
    return recommendations.slice(0, 8);
  }

  private generateErrorDetails(errors: any[]): ErrorDetail[] {
    return errors.map(error => ({
      error,
      highlighted: this.highlightError(error),
    }));
  }

  private highlightError(error: any): string {
    // Generate highlighted HTML for the error
    // This would include the original error with key parts highlighted

    let html = '<div class="error-detail">';

    // Highlight the error message
    html += `<div class="error-message"><strong>Message:</strong> ${this.escapeHtml(
      error.message
    )}</div>`;

    // Highlight the timestamp
    html += `<div class="error-timestamp"><strong>Time:</strong> ${error.timestamp.toISOString()}</div>`;

    // Highlight the error level
    html += `<div class="error-level"><strong>Level:</strong> <span class="level-${error.level}">${error.level}</span></div>`;

    // Highlight the stack trace if available
    if (error.stackTrace && error.stackTrace.length > 0) {
      html += '<div class="error-stack"><strong>Stack Trace:</strong><pre>';
      for (const frame of error.stackTrace) {
        html += `  at ${frame.function || 'anonymous'} (${this.escapeHtml(
          frame.file
        )}:${frame.line}`;
        if (frame.column) {
          html += `:${frame.column}`;
        }
        html += ')\n';
      }
      html += '</pre></div>';
    }

    // Highlight context if available
    if (error.context) {
      html += '<div class="error-context"><strong>Context:</strong><ul>';
      if (error.context.component) {
        html += `<li><strong>Component:</strong> ${this.escapeHtml(
          error.context.component
        )}</li>`;
      }
      if (error.context.environment) {
        html += `<li><strong>Environment:</strong> ${this.escapeHtml(
          error.context.environment
        )}</li>`;
      }
      if (error.context.user) {
        html += `<li><strong>User:</strong> ${this.escapeHtml(
          error.context.user
        )}</li>`;
      }
      html += '</ul></div>';
    }

    html += '</div>';

    return html;
  }

  private escapeHtml(text: string): string {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    };
    return text.replace(/[&<>"']/g, m => map[m]);
  }
}
