# Error Intelligence Assistant

An AI-powered system that automatically analyzes error logs and failure reports from multiple sources (tests, applications, servers, tickets, pipelines) in HTML format. The system groups similar failures, identifies patterns, predicts root causes, and generates executive summaries.

## Features

- **Multi-Source Support**: Parse HTML error logs from tests, applications, servers, tickets, and CI/CD pipelines
- **Intelligent Grouping**: Automatically group similar failures based on stack traces and error messages
- **Pattern Detection**: Identify temporal, component, and environmental patterns across failures
- **Root Cause Analysis**: Generate root cause hypotheses with confidence scores
- **Severity & Priority Scoring**: Assign severity levels and priorities to issues
- **Business Impact Assessment**: Evaluate business impact across multiple categories
- **Executive Summaries**: Generate actionable insights for technical and non-technical stakeholders
- **Multiple Export Formats**: Export analysis results in JSON, Markdown, and HTML

## Installation

```bash
npm install
npm run build
```

## Usage

### Command Line Interface

```bash
# Analyze a single HTML file
npm run cli error-log.html

# Analyze multiple files and output to JSON
npm run cli -- -f json -o report.json log1.html log2.html

# Analyze with custom weights
npm run cli -- --severity-weight 0.5 --frequency-weight 0.3 log.html

# Generate HTML report
npm run cli -- -f html -o report.html error-logs/*.html

# Show help
npm run cli -- --help
```

### Programmatic API

```typescript
import { ErrorIntelligenceAssistant } from 'error-intelligence-assistant';
import * as fs from 'fs';

// Initialize the assistant
const assistant = new ErrorIntelligenceAssistant({
  weightageConfig: {
    severityWeight: 0.35,
    frequencyWeight: 0.25,
    impactWeight: 0.30,
    recencyWeight: 0.10,
  },
});

// Read HTML files
const htmlFiles = [
  { name: 'test-results.html', content: fs.readFileSync('test-results.html', 'utf-8') },
  { name: 'server-logs.html', content: fs.readFileSync('server-logs.html', 'utf-8') },
];

// Process files
const result = await assistant.processFiles(htmlFiles);

// Access analysis results
console.log(`Total Errors: ${result.summary.overview.totalErrors}`);
console.log(`Critical Issues: ${result.summary.overview.criticalIssues}`);

// Export to different formats
const jsonReport = assistant.exportToJSON(result.analysis);
const markdownReport = assistant.exportToMarkdown(result.summary);
```

## Configuration

### Weightage Configuration

Customize how issues are prioritized by adjusting weights (must sum to 1.0):

```typescript
{
  severityWeight: 0.35,    // Impact of error severity (default: 35%)
  frequencyWeight: 0.25,   // Impact of error frequency (default: 25%)
  impactWeight: 0.30,      // Impact on business operations (default: 30%)
  recencyWeight: 0.10      // How recent the errors are (default: 10%)
}
```

## Development

```bash
# Build the project
npm run build

# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Generate coverage report
npm run test:coverage
```

## Project Structure

```
src/
  ├── types/              # TypeScript type definitions
  ├── components/
  │   ├── parser/         # HTML parsing
  │   ├── extractor/      # Error extraction
  │   ├── normalizer/     # Data normalization
  │   ├── grouper/        # Failure grouping
  │   ├── detector/       # Pattern detection
  │   ├── analyzer/       # Root cause analysis
  │   ├── scorer/         # Severity & priority scoring
  │   ├── impact/         # Business impact analysis
  │   ├── weightage/      # Weightage calculation
  │   ├── generator/      # Summary generation
  │   └── exporter/       # Export engine
  └── index.ts            # Main entry point
```

## Testing

The project uses a comprehensive testing strategy:

- **Unit Tests**: Test specific scenarios with known inputs and outputs
- **Property-Based Tests**: Verify universal properties across all inputs using fast-check

Each property-based test runs a minimum of 100 iterations to ensure thorough coverage.

## License

MIT
