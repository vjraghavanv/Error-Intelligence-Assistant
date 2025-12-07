const { ErrorIntelligenceAssistant } = require('./dist/index.js');
const fs = require('fs');

async function test() {
  console.log('Testing Error Intelligence Assistant...\n');

  // Initialize
  const assistant = new ErrorIntelligenceAssistant();

  // Read test file
  const htmlContent = fs.readFileSync('test-error.html', 'utf-8');

  // Analyze
  console.log('Analyzing errors...');
  const analysis = await assistant.analyzeHTMLFiles([htmlContent]);

  // Generate summary
  const summary = assistant.generateExecutiveSummary(analysis);

  // Display results
  console.log('\n=== ANALYSIS RESULTS ===\n');
  console.log(`Total Errors: ${summary.overview.totalErrors}`);
  console.log(`Failure Groups: ${summary.overview.totalGroups}`);
  console.log(`Critical Issues: ${summary.overview.criticalIssues}`);
  console.log(`Average Weightage: ${summary.overview.averageWeightage.toFixed(2)}`);

  console.log('\n=== TOP ISSUES ===\n');
  summary.topIssues.forEach((issue, i) => {
    console.log(`${i + 1}. ${issue.label}`);
    console.log(`   Severity: ${issue.severity} | Priority: ${issue.priority} | Weightage: ${issue.weightage.toFixed(2)}`);
    console.log(`   ${issue.summary}\n`);
  });

  console.log('=== PATTERNS DETECTED ===\n');
  console.log(`Found ${analysis.patterns.length} pattern(s)`);
  analysis.patterns.forEach(pattern => {
    console.log(`- ${pattern.type}: ${pattern.description}`);
  });

  console.log('\n=== ROOT CAUSES ===\n');
  analysis.rootCauses.slice(0, 3).forEach(rc => {
    console.log(`- ${rc.hypothesis} (Confidence: ${(rc.confidence * 100).toFixed(0)}%)`);
  });

  console.log('\n✅ Test completed successfully!');
}

test().catch(console.error);
