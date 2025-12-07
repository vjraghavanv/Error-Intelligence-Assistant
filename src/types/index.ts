// Core type definitions for Error Intelligence Assistant

// ========== HTML Parser Types ==========
export interface HTMLParser {
  parse(htmlContent: string): ParsedHTML;
}

export interface ParsedHTML {
  title: string;
  body: string;
  metadata: Record<string, string>;
  structure: HTMLElement[];
}

export interface HTMLElement {
  tag: string;
  attributes: Record<string, string>;
  content: string;
  children: HTMLElement[];
}

// ========== Error Extractor Types ==========
export interface ErrorExtractor {
  extract(parsed: ParsedHTML): RawError[];
}

export interface RawError {
  message: string;
  stackTrace?: string;
  timestamp?: Date;
  level?: string;
  context?: Record<string, any>;
  sourceType?: SourceType;
  rawHTML: string;
}

export enum SourceType {
  Test = 'test',
  Application = 'application',
  Server = 'server',
  Ticket = 'ticket',
  Pipeline = 'pipeline',
  Unknown = 'unknown'
}

// ========== Data Normalizer Types ==========
export interface DataNormalizer {
  normalize(rawError: RawError): NormalizedError;
}

export interface NormalizedError {
  id: string;
  message: string;
  stackTrace: StackFrame[];
  timestamp: Date;
  level: ErrorLevel;
  sourceType: SourceType;
  context: ErrorContext;
  fingerprint: string;
}

export interface StackFrame {
  file: string;
  line: number;
  column?: number;
  function?: string;
}

export enum ErrorLevel {
  Fatal = 'fatal',
  Error = 'error',
  Warning = 'warning',
  Info = 'info'
}

export interface ErrorContext {
  environment?: string;
  component?: string;
  user?: string;
  request?: string;
  metadata: Record<string, any>;
}

// ========== Failure Grouper Types ==========
export interface FailureGrouper {
  group(errors: NormalizedError[]): FailureGroup[];
}

export interface FailureGroup {
  id: string;
  label: string;
  errors: NormalizedError[];
  commonFingerprint: string;
  representativeError: NormalizedError;
  count: number;
}

// ========== Pattern Detector Types ==========
export interface PatternDetector {
  detectPatterns(groups: FailureGroup[]): Pattern[];
}

export interface Pattern {
  id: string;
  type: PatternType;
  description: string;
  evidence: Evidence[];
  significance: number;
  affectedGroups: string[];
}

export enum PatternType {
  Temporal = 'temporal',
  Component = 'component',
  Environmental = 'environmental',
  Cascading = 'cascading'
}

export interface Evidence {
  groupId: string;
  errorIds: string[];
  description: string;
}

// ========== Root Cause Analyzer Types ==========
export interface RootCauseAnalyzer {
  analyze(groups: FailureGroup[], patterns: Pattern[]): RootCause[];
}

export interface RootCause {
  id: string;
  hypothesis: string;
  confidence: number;
  evidence: Evidence[];
  affectedGroups: string[];
  suggestedActions: string[];
}

// ========== Severity & Priority Scorer Types ==========
export interface SeverityPriorityScorer {
  score(group: FailureGroup, patterns: Pattern[]): ScoringResult;
}

export interface ScoringResult {
  severity: Severity;
  priority: Priority;
  factors: ScoringFactor[];
  needsManualReview?: boolean;
}

export enum Severity {
  Critical = 'critical',
  High = 'high',
  Medium = 'medium',
  Low = 'low'
}

export enum Priority {
  P0 = 'P0',
  P1 = 'P1',
  P2 = 'P2',
  P3 = 'P3',
  P4 = 'P4'
}

export interface ScoringFactor {
  name: string;
  value: number;
  weight: number;
  description: string;
}

// ========== Business Impact Analyzer Types ==========
export interface BusinessImpactAnalyzer {
  analyze(group: FailureGroup, scoring: ScoringResult): BusinessImpact;
}

export interface BusinessImpact {
  categories: ImpactCategory[];
  overallImpact: ImpactLevel;
  quantitativeEstimate?: QuantitativeImpact;
  description: string;
  isUnknown?: boolean;
}

export enum ImpactCategory {
  Revenue = 'revenue',
  UserExperience = 'user_experience',
  Security = 'security',
  Compliance = 'compliance',
  Operational = 'operational'
}

export enum ImpactLevel {
  Severe = 'severe',
  Significant = 'significant',
  Moderate = 'moderate',
  Minor = 'minor',
  Negligible = 'negligible'
}

export interface QuantitativeImpact {
  affectedUsers?: number;
  estimatedRevenueLoss?: number;
  downtime?: number;
}

// ========== Weightage Calculator Types ==========
export interface WeightageCalculator {
  calculate(
    group: FailureGroup,
    scoring: ScoringResult,
    impact: BusinessImpact
  ): WeightageScore;
}

export interface WeightageScore {
  total: number;
  components: WeightageComponent[];
  rank?: number;
}

export interface WeightageComponent {
  name: string;
  value: number;
  weight: number;
  contribution: number;
}

export interface WeightageConfig {
  severityWeight: number;
  frequencyWeight: number;
  impactWeight: number;
  recencyWeight: number;
}

// ========== Summary Generator Types ==========
export interface SummaryGenerator {
  generateExecutiveSummary(analysis: AnalysisResult): ExecutiveSummary;
  generateDetailView(groupId: string, analysis: AnalysisResult): DetailView;
}

export interface AnalysisResult {
  groups: FailureGroup[];
  patterns: Pattern[];
  rootCauses: RootCause[];
  scorings: Map<string, ScoringResult>;
  impacts: Map<string, BusinessImpact>;
  weightages: Map<string, WeightageScore>;
}

export interface ExecutiveSummary {
  overview: OverviewMetrics;
  topIssues: IssueHighlight[];
  trends: TrendAnalysis[];
  recommendations: string[];
  generatedAt: Date;
}

export interface OverviewMetrics {
  totalErrors: number;
  totalGroups: number;
  criticalIssues: number;
  averageWeightage: number;
}

export interface IssueHighlight {
  groupId: string;
  label: string;
  severity: Severity;
  priority: Priority;
  weightage: number;
  impact: string;
  summary: string;
}

export interface TrendAnalysis {
  metric: string;
  current: number;
  previous?: number;
  change?: number;
  interpretation: string;
}

export interface DetailView {
  group: FailureGroup;
  scoring: ScoringResult;
  impact: BusinessImpact;
  weightage: WeightageScore;
  relatedPatterns: Pattern[];
  relatedRootCauses: RootCause[];
  errorDetails: ErrorDetail[];
}

export interface ErrorDetail {
  error: NormalizedError;
  highlighted: string;
}

// ========== Export Engine Types ==========
export interface ExportEngine {
  exportJSON(analysis: AnalysisResult): string;
  exportMarkdown(summary: ExecutiveSummary): string;
  exportHTML(summary: ExecutiveSummary, details: DetailView[]): string;
}
