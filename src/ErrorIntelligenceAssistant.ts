import { CheerioHTMLParser } from './components/parser';
import { HeuristicErrorExtractor } from './components/extractor';
import { StandardDataNormalizer } from './components/normalizer';
import { StandardFailureGrouper } from './components/grouper';
import { StandardPatternDetector } from './components/detector';
import { StandardRootCauseAnalyzer } from './components/analyzer';
import { StandardSeverityPriorityScorer } from './components/scorer';
import { StandardBusinessImpactAnalyzer } from './components/impact';
import { StandardWeightageCalculator } from './components/weightage';
import { StandardSummaryGenerator } from './components/generator';
import { StandardExportEngine } from './components/exporter';

import {
  AnalysisResult,
  ExecutiveSummary,
  DetailView,
  FailureGroup,

  ScoringResult,
  BusinessImpact,
  WeightageScore,
  WeightageConfig,
} from './types';

export interface AnalysisOptions {
  weightageConfig?: Partial<WeightageConfig>;
  similarityThreshold?: number;
  temporalWindowMs?: number;
}

export class ErrorIntelligenceAssistant {
  private parser: CheerioHTMLParser;
  private extractor: HeuristicErrorExtractor;
  private normalizer: StandardDataNormalizer;
  private grouper: StandardFailureGrouper;
  private patternDetector: StandardPatternDetector;
  private rootCauseAnalyzer: StandardRootCauseAnalyzer;
  private scorer: StandardSeverityPriorityScorer;
  private impactAnalyzer: StandardBusinessImpactAnalyzer;
  private weightageCalculator: StandardWeightageCalculator;
  private summaryGenerator: StandardSummaryGenerator;
  private exportEngine: StandardExportEngine;

  constructor(options?: AnalysisOptions) {
    // Initialize all components
    this.parser = new CheerioHTMLParser();
    this.extractor = new HeuristicErrorExtractor();
    this.normalizer = new StandardDataNormalizer();
    this.grouper = new StandardFailureGrouper(options?.similarityThreshold);
    this.patternDetector = new StandardPatternDetector(options?.temporalWindowMs);
    this.rootCauseAnalyzer = new StandardRootCauseAnalyzer();
    this.scorer = new StandardSeverityPriorityScorer();
    this.impactAnalyzer = new StandardBusinessImpactAnalyzer();
    this.weightageCalculator = new StandardWeightageCalculator(
      options?.weightageConfig
    );
    this.summaryGenerator = new StandardSummaryGenerator();
    this.exportEngine = new StandardExportEngine();
  }

  /**
   * Analyze HTML error logs and generate comprehensive analysis
   */
  async analyzeHTMLFiles(htmlContents: string[]): Promise<AnalysisResult> {
    try {
      // Step 1: Parse HTML files
      console.log('Step 1: Parsing HTML files...');
      const parsedFiles = htmlContents.map(html => this.parser.parse(html));

      // Step 2: Extract errors from parsed HTML
      console.log('Step 2: Extracting errors...');
      const rawErrors = parsedFiles.flatMap(parsed => this.extractor.extract(parsed));

      if (rawErrors.length === 0) {
        throw new Error('No errors found in the provided HTML files');
      }

      // Step 3: Normalize errors
      console.log('Step 3: Normalizing errors...');
      const normalizedErrors = rawErrors.map(raw => this.normalizer.normalize(raw));

      // Step 4: Group similar errors
      console.log('Step 4: Grouping similar errors...');
      const groups = this.grouper.group(normalizedErrors);

      // Step 5: Detect patterns
      console.log('Step 5: Detecting patterns...');
      const patterns = this.patternDetector.detectPatterns(groups);

      // Step 6: Analyze root causes
      console.log('Step 6: Analyzing root causes...');
      const rootCauses = this.rootCauseAnalyzer.analyze(groups, patterns);

      // Step 7: Score severity and priority for each group
      console.log('Step 7: Scoring severity and priority...');
      const scorings = new Map<string, ScoringResult>();
      for (const group of groups) {
        const scoring = this.scorer.score(group, patterns);
        scorings.set(group.id, scoring);
      }

      // Step 8: Analyze business impact for each group
      console.log('Step 8: Analyzing business impact...');
      const impacts = new Map<string, BusinessImpact>();
      for (const group of groups) {
        const scoring = scorings.get(group.id)!;
        const impact = this.impactAnalyzer.analyze(group, scoring);
        impacts.set(group.id, impact);
      }

      // Step 9: Calculate weightage scores
      console.log('Step 9: Calculating weightage scores...');
      const weightages = new Map<string, WeightageScore>();
      for (const group of groups) {
        const scoring = scorings.get(group.id)!;
        const impact = impacts.get(group.id)!;
        const weightage = this.weightageCalculator.calculate(group, scoring, impact);
        weightages.set(group.id, weightage);
      }

      // Step 10: Sort groups by weightage (with recency tiebreaker)
      console.log('Step 10: Sorting by weightage...');
      const sortedGroups = this.sortGroupsByWeightage(groups, weightages);

      console.log('Analysis complete!');

      return {
        groups: sortedGroups,
        patterns,
        rootCauses,
        scorings,
        impacts,
        weightages,
      };
    } catch (error) {
      console.error('Error during analysis:', error);
      throw error;
    }
  }

  /**
   * Generate executive summary from analysis results
   */
  generateExecutiveSummary(analysis: AnalysisResult): ExecutiveSummary {
    return this.summaryGenerator.generateExecutiveSummary(analysis);
  }

  /**
   * Generate detailed view for a specific failure group
   */
  generateDetailView(groupId: string, analysis: AnalysisResult): DetailView {
    return this.summaryGenerator.generateDetailView(groupId, analysis);
  }

  /**
   * Export analysis results to JSON
   */
  exportToJSON(analysis: AnalysisResult): string {
    return this.exportEngine.exportJSON(analysis);
  }

  /**
   * Export executive summary to Markdown
   */
  exportToMarkdown(summary: ExecutiveSummary): string {
    return this.exportEngine.exportMarkdown(summary);
  }

  /**
   * Export executive summary and details to HTML
   */
  exportToHTML(summary: ExecutiveSummary, details: DetailView[]): string {
    return this.exportEngine.exportHTML(summary, details);
  }

  /**
   * Sort groups by weightage score (descending) with recency tiebreaker
   */
  private sortGroupsByWeightage(
    groups: FailureGroup[],
    weightages: Map<string, WeightageScore>
  ): FailureGroup[] {
    return [...groups].sort((a, b) => {
      const weightageA = weightages.get(a.id)?.total ?? 0;
      const weightageB = weightages.get(b.id)?.total ?? 0;

      // Primary sort: by weightage (descending)
      if (weightageA !== weightageB) {
        return weightageB - weightageA;
      }

      // Tiebreaker: by recency (most recent first)
      const recentA = this.getMostRecentTimestamp(a);
      const recentB = this.getMostRecentTimestamp(b);

      return recentB - recentA;
    });
  }

  /**
   * Get the most recent error timestamp from a group
   */
  private getMostRecentTimestamp(group: FailureGroup): number {
    return Math.max(...group.errors.map(e => e.timestamp.getTime()));
  }

  /**
   * Process multiple HTML files with error handling
   */
  async processFiles(htmlFiles: { name: string; content: string }[]): Promise<{
    analysis: AnalysisResult;
    summary: ExecutiveSummary;
    errors: string[];
  }> {
    const errors: string[] = [];
    const validContents: string[] = [];

    // Validate and collect valid HTML contents
    for (const file of htmlFiles) {
      try {
        if (!file.content || file.content.trim().length === 0) {
          errors.push(`File "${file.name}" is empty`);
          continue;
        }
        validContents.push(file.content);
      } catch (error) {
        errors.push(`Error processing file "${file.name}": ${error}`);
      }
    }

    if (validContents.length === 0) {
      throw new Error('No valid HTML files to process');
    }

    // Perform analysis
    const analysis = await this.analyzeHTMLFiles(validContents);
    const summary = this.generateExecutiveSummary(analysis);

    return {
      analysis,
      summary,
      errors,
    };
  }
}
