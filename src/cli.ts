#!/usr/bin/env node

import * as fs from 'fs';
import * as path from 'path';
import { ErrorIntelligenceAssistant } from './ErrorIntelligenceAssistant';
import { WeightageConfig } from './types';

interface CLIOptions {
  files: string[];
  output?: string;
  format?: 'json' | 'markdown' | 'html';
  severityWeight?: number;
  frequencyWeight?: number;
  impactWeight?: number;
  recencyWeight?: number;
  verbose?: boolean;
}

function parseArgs(): CLIOptions {
  const args = process.argv.slice(2);
  const options: CLIOptions = {
    files: [],
    format: 'markdown',
    verbose: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    switch (arg) {
      case '-o':
      case '--output':
        options.output = args[++i];
        break;
      case '-f':
      case '--format':
        const format = args[++i];
        if (format === 'json' || format === 'markdown' || format === 'html') {
          options.format = format;
        } else {
          console.error(`Invalid format: ${format}. Use json, markdown, or html.`);
          process.exit(1);
        }
        break;
      case '--severity-weight':
        options.severityWeight = parseFloat(args[++i]);
        break;
      case '--frequency-weight':
        options.frequencyWeight = parseFloat(args[++i]);
        break;
      case '--impact-weight':
        options.impactWeight = parseFloat(args[++i]);
        break;
      case '--recency-weight':
        options.recencyWeight = parseFloat(args[++i]);
        break;
      case '-v':
      case '--verbose':
        options.verbose = true;
        break;
      case '-h':
      case '--help':
        printHelp();
        process.exit(0);
        break;
      default:
        if (arg.startsWith('-')) {
          console.error(`Unknown option: ${arg}`);
          printHelp();
          process.exit(1);
        } else {
          options.files.push(arg);
        }
    }
  }

  return options;
}

function printHelp() {
  console.log(`
Error Intelligence Assistant - CLI

Usage: error-intelligence-assistant [options] <html-files...>

Options:
  -o, --output <file>           Output file path (default: stdout)
  -f, --format <format>         Output format: json, markdown, html (default: markdown)
  --severity-weight <number>    Weight for severity (default: 0.35)
  --frequency-weight <number>   Weight for frequency (default: 0.25)
  --impact-weight <number>      Weight for business impact (default: 0.30)
  --recency-weight <number>     Weight for recency (default: 0.10)
  -v, --verbose                 Enable verbose logging
  -h, --help                    Show this help message

Examples:
  # Analyze a single HTML file
  error-intelligence-assistant error-log.html

  # Analyze multiple files and output to JSON
  error-intelligence-assistant -f json -o report.json log1.html log2.html

  # Analyze with custom weights
  error-intelligence-assistant --severity-weight 0.5 --frequency-weight 0.3 log.html

  # Generate HTML report
  error-intelligence-assistant -f html -o report.html error-logs/*.html
`);
}

async function main() {
  const options = parseArgs();

  if (options.files.length === 0) {
    console.error('Error: No HTML files specified');
    printHelp();
    process.exit(1);
  }

  // Validate files exist
  for (const file of options.files) {
    if (!fs.existsSync(file)) {
      console.error(`Error: File not found: ${file}`);
      process.exit(1);
    }
  }

  try {
    // Configure weightage if custom weights provided
    const weightageConfig: Partial<WeightageConfig> = {};
    if (options.severityWeight !== undefined) {
      weightageConfig.severityWeight = options.severityWeight;
    }
    if (options.frequencyWeight !== undefined) {
      weightageConfig.frequencyWeight = options.frequencyWeight;
    }
    if (options.impactWeight !== undefined) {
      weightageConfig.impactWeight = options.impactWeight;
    }
    if (options.recencyWeight !== undefined) {
      weightageConfig.recencyWeight = options.recencyWeight;
    }

    // Initialize assistant
    const assistant = new ErrorIntelligenceAssistant({
      weightageConfig: Object.keys(weightageConfig).length > 0 ? weightageConfig : undefined,
    });

    if (options.verbose) {
      console.log(`Analyzing ${options.files.length} file(s)...`);
    }

    // Read HTML files
    const htmlFiles = options.files.map(file => ({
      name: path.basename(file),
      content: fs.readFileSync(file, 'utf-8'),
    }));

    // Process files
    const result = await assistant.processFiles(htmlFiles);

    // Report any file processing errors
    if (result.errors.length > 0 && options.verbose) {
      console.error('\nWarnings:');
      result.errors.forEach(err => console.error(`  - ${err}`));
    }

    // Generate output based on format
    let output: string;

    switch (options.format) {
      case 'json':
        output = assistant.exportToJSON(result.analysis);
        break;

      case 'html':
        // Generate detail views for top issues
        const detailViews = result.summary.topIssues.slice(0, 5).map(issue =>
          assistant.generateDetailView(issue.groupId, result.analysis)
        );
        output = assistant.exportToHTML(result.summary, detailViews);
        break;

      case 'markdown':
      default:
        output = assistant.exportToMarkdown(result.summary);
        break;
    }

    // Write output
    if (options.output) {
      fs.writeFileSync(options.output, output, 'utf-8');
      if (options.verbose) {
        console.log(`\nReport written to: ${options.output}`);
      }
    } else {
      console.log(output);
    }

    // Print summary to stderr if verbose
    if (options.verbose) {
      console.error('\nAnalysis Summary:');
      console.error(`  Total Errors: ${result.summary.overview.totalErrors}`);
      console.error(`  Failure Groups: ${result.summary.overview.totalGroups}`);
      console.error(`  Critical Issues: ${result.summary.overview.criticalIssues}`);
      console.error(`  Average Weightage: ${result.summary.overview.averageWeightage.toFixed(2)}`);
    }

    process.exit(0);
  } catch (error) {
    console.error('Error during analysis:', error);
    process.exit(1);
  }
}

// Run CLI
if (require.main === module) {
  main().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}
