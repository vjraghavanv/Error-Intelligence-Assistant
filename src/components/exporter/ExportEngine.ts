import {
  ExportEngine,
  AnalysisResult,
  ExecutiveSummary,
  DetailView,
} from '../../types';

export class StandardExportEngine implements ExportEngine {
  exportJSON(analysis: AnalysisResult): string {
    // Convert Maps to objects for JSON serialization
    const serializable = {
      groups: analysis.groups,
      patterns: analysis.patterns,
      rootCauses: analysis.rootCauses,
      scorings: Object.fromEntries(analysis.scorings),
      impacts: Object.fromEntries(analysis.impacts),
      weightages: Object.fromEntries(analysis.weightages),
    };

    return JSON.stringify(serializable, null, 2);
  }

  exportMarkdown(summary: ExecutiveSummary): string {
    let markdown = '';

    // Title
    markdown += '# Error Intelligence Analysis Report\n\n';
    markdown += `Generated: ${summary.generatedAt.toISOString()}\n\n`;

    // Overview Section
    markdown += '## Overview\n\n';
    markdown += `- **Total Errors:** ${summary.overview.totalErrors}\n`;
    markdown += `- **Failure Groups:** ${summary.overview.totalGroups}\n`;
    markdown += `- **Critical Issues:** ${summary.overview.criticalIssues}\n`;
    markdown += `- **Average Weightage:** ${summary.overview.averageWeightage.toFixed(2)}\n\n`;

    // Top Issues Section
    if (summary.topIssues.length > 0) {
      markdown += '## Top Issues\n\n';

      for (let i = 0; i < summary.topIssues.length; i++) {
        const issue = summary.topIssues[i];
        markdown += `### ${i + 1}. ${issue.label}\n\n`;
        markdown += `- **Severity:** ${issue.severity}\n`;
        markdown += `- **Priority:** ${issue.priority}\n`;
        markdown += `- **Weightage Score:** ${issue.weightage.toFixed(2)}\n`;
        markdown += `- **Summary:** ${issue.summary}\n`;
        markdown += `- **Business Impact:** ${issue.impact}\n\n`;
      }
    }

    // Recommendations Section
    if (summary.recommendations.length > 0) {
      markdown += '## Recommendations\n\n';

      for (let i = 0; i < summary.recommendations.length; i++) {
        markdown += `${i + 1}. ${summary.recommendations[i]}\n`;
      }
      markdown += '\n';
    }

    // Trends Section (if available)
    if (summary.trends.length > 0) {
      markdown += '## Trends\n\n';

      for (const trend of summary.trends) {
        markdown += `### ${trend.metric}\n\n`;
        markdown += `- **Current:** ${trend.current}\n`;
        if (trend.previous !== undefined) {
          markdown += `- **Previous:** ${trend.previous}\n`;
        }
        if (trend.change !== undefined) {
          const changeSign = trend.change >= 0 ? '+' : '';
          markdown += `- **Change:** ${changeSign}${trend.change}\n`;
        }
        markdown += `- **Interpretation:** ${trend.interpretation}\n\n`;
      }
    }

    return markdown;
  }

  exportHTML(summary: ExecutiveSummary, details: DetailView[]): string {
    let html = '';

    // HTML Header
    html += '<!DOCTYPE html>\n';
    html += '<html lang="en">\n';
    html += '<head>\n';
    html += '  <meta charset="UTF-8">\n';
    html += '  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n';
    html += '  <title>Error Intelligence Analysis Report</title>\n';
    html += this.generateCSS();
    html += '</head>\n';
    html += '<body>\n';

    // Main Container
    html += '  <div class="container">\n';

    // Header
    html += '    <header>\n';
    html += '      <h1>Error Intelligence Analysis Report</h1>\n';
    html += `      <p class="timestamp">Generated: ${summary.generatedAt.toLocaleString()}</p>\n`;
    html += '    </header>\n\n';

    // Overview Section
    html += '    <section class="overview">\n';
    html += '      <h2>Overview</h2>\n';
    html += '      <div class="metrics">\n';
    html += `        <div class="metric"><span class="label">Total Errors:</span> <span class="value">${summary.overview.totalErrors}</span></div>\n`;
    html += `        <div class="metric"><span class="label">Failure Groups:</span> <span class="value">${summary.overview.totalGroups}</span></div>\n`;
    html += `        <div class="metric"><span class="label">Critical Issues:</span> <span class="value critical">${summary.overview.criticalIssues}</span></div>\n`;
    html += `        <div class="metric"><span class="label">Average Weightage:</span> <span class="value">${summary.overview.averageWeightage.toFixed(2)}</span></div>\n`;
    html += '      </div>\n';
    html += '    </section>\n\n';

    // Top Issues Section
    if (summary.topIssues.length > 0) {
      html += '    <section class="top-issues">\n';
      html += '      <h2>Top Issues</h2>\n';

      for (const issue of summary.topIssues) {
        html += `      <div class="issue severity-${issue.severity.toLowerCase()}">\n`;
        html += `        <h3>${this.escapeHtml(issue.label)}</h3>\n`;
        html += '        <div class="issue-details">\n';
        html += `          <span class="badge severity">${issue.severity}</span>\n`;
        html += `          <span class="badge priority">${issue.priority}</span>\n`;
        html += `          <span class="badge weightage">Weightage: ${issue.weightage.toFixed(2)}</span>\n`;
        html += '        </div>\n';
        html += `        <p class="summary">${this.escapeHtml(issue.summary)}</p>\n`;
        html += `        <p class="impact"><strong>Business Impact:</strong> ${this.escapeHtml(issue.impact)}</p>\n`;
        html += '      </div>\n';
      }

      html += '    </section>\n\n';
    }

    // Recommendations Section
    if (summary.recommendations.length > 0) {
      html += '    <section class="recommendations">\n';
      html += '      <h2>Recommendations</h2>\n';
      html += '      <ol>\n';

      for (const recommendation of summary.recommendations) {
        html += `        <li>${this.escapeHtml(recommendation)}</li>\n`;
      }

      html += '      </ol>\n';
      html += '    </section>\n\n';
    }

    // Detailed Views Section (if provided)
    if (details.length > 0) {
      html += '    <section class="details">\n';
      html += '      <h2>Detailed Analysis</h2>\n';

      for (const detail of details) {
        html += `      <div class="detail-group" id="group-${detail.group.id}">\n`;
        html += `        <h3>${this.escapeHtml(detail.group.label)}</h3>\n`;

        // Scoring info
        html += '        <div class="detail-scoring">\n';
        html += `          <p><strong>Severity:</strong> ${detail.scoring.severity}</p>\n`;
        html += `          <p><strong>Priority:</strong> ${detail.scoring.priority}</p>\n`;
        html += `          <p><strong>Weightage:</strong> ${detail.weightage.total.toFixed(2)}</p>\n`;
        html += '        </div>\n';

        // Related patterns
        if (detail.relatedPatterns.length > 0) {
          html += '        <div class="detail-patterns">\n';
          html += '          <h4>Related Patterns</h4>\n';
          html += '          <ul>\n';
          for (const pattern of detail.relatedPatterns) {
            html += `            <li><strong>${pattern.type}:</strong> ${this.escapeHtml(pattern.description)}</li>\n`;
          }
          html += '          </ul>\n';
          html += '        </div>\n';
        }

        // Related root causes
        if (detail.relatedRootCauses.length > 0) {
          html += '        <div class="detail-root-causes">\n';
          html += '          <h4>Root Causes</h4>\n';
          html += '          <ul>\n';
          for (const rc of detail.relatedRootCauses) {
            html += `            <li><strong>Confidence ${(rc.confidence * 100).toFixed(0)}%:</strong> ${this.escapeHtml(rc.hypothesis)}</li>\n`;
          }
          html += '          </ul>\n';
          html += '        </div>\n';
        }

        html += '      </div>\n';
      }

      html += '    </section>\n\n';
    }

    // Footer
    html += '    <footer>\n';
    html += '      <p>Error Intelligence Assistant - Automated Error Analysis</p>\n';
    html += '    </footer>\n';

    html += '  </div>\n';
    html += '</body>\n';
    html += '</html>\n';

    return html;
  }

  private generateCSS(): string {
    return `  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      line-height: 1.6;
      color: #333;
      background-color: #f5f5f5;
      padding: 20px;
    }

    .container {
      max-width: 1200px;
      margin: 0 auto;
      background-color: white;
      padding: 40px;
      border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }

    header {
      border-bottom: 3px solid #2c3e50;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }

    h1 {
      color: #2c3e50;
      font-size: 2.5em;
      margin-bottom: 10px;
    }

    h2 {
      color: #34495e;
      font-size: 1.8em;
      margin-top: 30px;
      margin-bottom: 20px;
      border-bottom: 2px solid #ecf0f1;
      padding-bottom: 10px;
    }

    h3 {
      color: #2c3e50;
      font-size: 1.3em;
      margin-bottom: 10px;
    }

    h4 {
      color: #34495e;
      font-size: 1.1em;
      margin-top: 15px;
      margin-bottom: 10px;
    }

    .timestamp {
      color: #7f8c8d;
      font-size: 0.9em;
    }

    .overview {
      background-color: #ecf0f1;
      padding: 20px;
      border-radius: 6px;
      margin-bottom: 30px;
    }

    .metrics {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 15px;
      margin-top: 15px;
    }

    .metric {
      background-color: white;
      padding: 15px;
      border-radius: 4px;
      border-left: 4px solid #3498db;
    }

    .metric .label {
      font-weight: 600;
      color: #7f8c8d;
      display: block;
      margin-bottom: 5px;
    }

    .metric .value {
      font-size: 1.5em;
      font-weight: bold;
      color: #2c3e50;
    }

    .metric .value.critical {
      color: #e74c3c;
    }

    .issue {
      background-color: #fff;
      border: 1px solid #ddd;
      border-left: 5px solid #3498db;
      padding: 20px;
      margin-bottom: 20px;
      border-radius: 4px;
    }

    .issue.severity-critical {
      border-left-color: #e74c3c;
      background-color: #fef5f5;
    }

    .issue.severity-high {
      border-left-color: #e67e22;
      background-color: #fef9f5;
    }

    .issue.severity-medium {
      border-left-color: #f39c12;
      background-color: #fffbf5;
    }

    .issue.severity-low {
      border-left-color: #95a5a6;
    }

    .issue-details {
      margin: 10px 0;
    }

    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 0.85em;
      font-weight: 600;
      margin-right: 8px;
      margin-bottom: 5px;
    }

    .badge.severity {
      background-color: #3498db;
      color: white;
    }

    .badge.priority {
      background-color: #9b59b6;
      color: white;
    }

    .badge.weightage {
      background-color: #1abc9c;
      color: white;
    }

    .summary {
      color: #555;
      margin: 10px 0;
    }

    .impact {
      color: #666;
      font-size: 0.95em;
      margin-top: 10px;
    }

    .recommendations ol {
      padding-left: 25px;
    }

    .recommendations li {
      margin-bottom: 10px;
      line-height: 1.8;
    }

    .detail-group {
      background-color: #f9f9f9;
      border: 1px solid #ddd;
      padding: 20px;
      margin-bottom: 20px;
      border-radius: 4px;
    }

    .detail-scoring {
      background-color: white;
      padding: 15px;
      border-radius: 4px;
      margin: 15px 0;
    }

    .detail-scoring p {
      margin-bottom: 5px;
    }

    .detail-patterns, .detail-root-causes {
      margin-top: 15px;
    }

    .detail-patterns ul, .detail-root-causes ul {
      padding-left: 25px;
    }

    .detail-patterns li, .detail-root-causes li {
      margin-bottom: 8px;
    }

    footer {
      margin-top: 50px;
      padding-top: 20px;
      border-top: 2px solid #ecf0f1;
      text-align: center;
      color: #7f8c8d;
      font-size: 0.9em;
    }

    @media print {
      body {
        background-color: white;
        padding: 0;
      }

      .container {
        box-shadow: none;
        padding: 20px;
      }
    }
  </style>
`;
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
