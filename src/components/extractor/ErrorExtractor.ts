import { ErrorExtractor, ParsedHTML, RawError, SourceType } from '../../types';

export class HeuristicErrorExtractor implements ErrorExtractor {
  extract(parsed: ParsedHTML): RawError[] {
    const htmlContent = this.reconstructHTML(parsed);

    // Try to identify source type first
    const sourceType = this.identifySourceType(parsed, htmlContent);

    // Extract errors based on common patterns
    const extractedErrors = this.extractErrorPatterns(parsed, htmlContent, sourceType);

    return extractedErrors;
  }

  private identifySourceType(parsed: ParsedHTML, htmlContent: string): SourceType {
    const content = (parsed.body + parsed.title + htmlContent).toLowerCase();
    
    // Test framework indicators
    if (
      content.includes('test') && (
        content.includes('failed') ||
        content.includes('assertion') ||
        content.includes('junit') ||
        content.includes('mocha') ||
        content.includes('jest') ||
        content.includes('pytest')
      )
    ) {
      return SourceType.Test;
    }

    // CI/CD Pipeline indicators
    if (
      content.includes('pipeline') ||
      content.includes('build') && content.includes('stage') ||
      content.includes('jenkins') ||
      content.includes('gitlab-ci') ||
      content.includes('github actions') ||
      content.includes('circleci')
    ) {
      return SourceType.Pipeline;
    }

    // Ticketing system indicators
    if (
      content.includes('ticket') ||
      content.includes('issue') && (content.includes('jira') || content.includes('github')) ||
      content.includes('bug report')
    ) {
      return SourceType.Ticket;
    }

    // Application server indicators
    if (
      content.includes('request') ||
      content.includes('response') ||
      content.includes('http') ||
      content.includes('server error') ||
      content.includes('exception')
    ) {
      return SourceType.Application;
    }

    // Server log indicators
    if (
      content.includes('server') ||
      content.includes('daemon') ||
      content.includes('service')
    ) {
      return SourceType.Server;
    }

    return SourceType.Unknown;
  }

  private extractErrorPatterns(
    parsed: ParsedHTML,
    htmlContent: string,
    sourceType: SourceType
  ): RawError[] {
    const errors: RawError[] = [];

    // Look for error indicators in the structure
    const errorElements = this.findErrorElements(parsed.structure);

    if (errorElements.length > 0) {
      // Extract from structured elements
      for (const elem of errorElements) {
        const error = this.extractFromElement(elem, sourceType, htmlContent);
        if (error) {
          errors.push(error);
        }
      }
    } else {
      // Fallback: extract from text content
      const textError = this.extractFromText(parsed.body, sourceType, htmlContent);
      if (textError) {
        errors.push(textError);
      }
    }

    return errors;
  }

  private findErrorElements(structure: any[]): any[] {
    const errorElements: any[] = [];

    const traverse = (elements: any[]) => {
      for (const elem of elements) {
        // Look for elements that likely contain errors
        const tag = elem.tag?.toLowerCase() || '';
        const className = elem.attributes?.class?.toLowerCase() || '';
        const id = elem.attributes?.id?.toLowerCase() || '';
        const content = elem.content?.toLowerCase() || '';

        if (
          tag === 'pre' ||
          tag === 'code' ||
          className.includes('error') ||
          className.includes('exception') ||
          className.includes('failure') ||
          className.includes('stack') ||
          id.includes('error') ||
          content.includes('error') ||
          content.includes('exception') ||
          content.includes('failed')
        ) {
          errorElements.push(elem);
        }

        if (elem.children && elem.children.length > 0) {
          traverse(elem.children);
        }
      }
    };

    traverse(structure);
    return errorElements;
  }

  private extractFromElement(elem: any, sourceType: SourceType, rawHTML: string): RawError | null {
    const content = this.getElementText(elem);
    
    if (!content || content.length < 10) {
      return null;
    }

    // Extract message (first line or first sentence)
    const lines = content.split('\n').filter(l => l.trim());
    const message = lines[0] || content.substring(0, 200);

    // Try to extract stack trace
    const stackTrace = this.extractStackTrace(content);

    // Try to extract timestamp
    const timestamp = this.extractTimestamp(content);

    // Try to extract error level
    const level = this.extractLevel(content);

    // Extract context
    const context = this.extractContext(content, sourceType);

    return {
      message: message.trim(),
      stackTrace,
      timestamp,
      level,
      context,
      sourceType,
      rawHTML,
    };
  }

  private extractFromText(text: string, sourceType: SourceType, rawHTML: string): RawError | null {
    if (!text || text.length < 10) {
      return null;
    }

    const lines = text.split('\n').filter(l => l.trim());
    
    // Look for error indicators
    const errorLine = lines.find(l => 
      l.toLowerCase().includes('error') ||
      l.toLowerCase().includes('exception') ||
      l.toLowerCase().includes('failed')
    );

    const message = errorLine || lines[0] || text.substring(0, 200);
    const stackTrace = this.extractStackTrace(text);
    const timestamp = this.extractTimestamp(text);
    const level = this.extractLevel(text);
    const context = this.extractContext(text, sourceType);

    return {
      message: message.trim(),
      stackTrace,
      timestamp,
      level,
      context,
      sourceType,
      rawHTML,
    };
  }

  private getElementText(elem: any): string {
    let text = elem.content || '';
    
    if (elem.children && elem.children.length > 0) {
      for (const child of elem.children) {
        text += '\n' + this.getElementText(child);
      }
    }

    return text;
  }

  private extractStackTrace(content: string): string | undefined {
    // Look for stack trace patterns
    const stackTracePatterns = [
      /at\s+[\w.$<>]+\s*\([^)]+\)/gm,  // JavaScript/Java style
      /File\s+"[^"]+",\s+line\s+\d+/gm,  // Python style
      /^\s+at\s+/gm,  // Generic "at" pattern
    ];

    for (const pattern of stackTracePatterns) {
      const matches = content.match(pattern);
      if (matches && matches.length > 2) {
        return matches.join('\n');
      }
    }

    // Look for multi-line indented content (common in stack traces)
    const lines = content.split('\n');
    const stackLines: string[] = [];
    let inStack = false;

    for (const line of lines) {
      if (line.match(/^\s{2,}/) && (line.includes('at ') || line.includes('File '))) {
        inStack = true;
        stackLines.push(line);
      } else if (inStack && line.match(/^\s{2,}/)) {
        stackLines.push(line);
      } else if (inStack) {
        break;
      }
    }

    return stackLines.length > 2 ? stackLines.join('\n') : undefined;
  }

  private extractTimestamp(content: string): Date | undefined {
    // Common timestamp patterns
    const timestampPatterns = [
      /\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}/,  // ISO format
      /\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2}/,  // US format
      /\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2}/,    // EU format
    ];

    for (const pattern of timestampPatterns) {
      const match = content.match(pattern);
      if (match) {
        const date = new Date(match[0]);
        if (!isNaN(date.getTime())) {
          return date;
        }
      }
    }

    return undefined;
  }

  private extractLevel(content: string): string | undefined {
    const lowerContent = content.toLowerCase();
    
    if (lowerContent.includes('fatal')) return 'fatal';
    if (lowerContent.includes('error')) return 'error';
    if (lowerContent.includes('warn')) return 'warning';
    if (lowerContent.includes('info')) return 'info';
    if (lowerContent.includes('debug')) return 'debug';

    return undefined;
  }

  private extractContext(content: string, sourceType: SourceType): Record<string, any> {
    const context: Record<string, any> = {};

    // Extract based on source type
    switch (sourceType) {
      case SourceType.Test:
        context.testName = this.extractTestName(content);
        break;
      case SourceType.Application:
        context.requestId = this.extractPattern(content, /request[_-]?id[:\s]+([a-zA-Z0-9-]+)/i);
        context.userId = this.extractPattern(content, /user[_-]?id[:\s]+([a-zA-Z0-9-]+)/i);
        break;
      case SourceType.Pipeline:
        context.buildNumber = this.extractPattern(content, /build[:\s#]+(\d+)/i);
        context.stage = this.extractPattern(content, /stage[:\s]+([a-zA-Z0-9-_]+)/i);
        break;
      case SourceType.Server:
        context.hostname = this.extractPattern(content, /host[:\s]+([a-zA-Z0-9.-]+)/i);
        break;
    }

    // Extract environment
    context.environment = this.extractPattern(
      content,
      /(?:env|environment)[:\s]+(production|staging|development|test)/i
    );

    return context;
  }

  private extractTestName(content: string): string | undefined {
    const patterns = [
      /test[:\s]+([^\n]+)/i,
      /describe[:\s]+([^\n]+)/i,
      /it[:\s]+([^\n]+)/i,
    ];

    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    return undefined;
  }

  private extractPattern(content: string, pattern: RegExp): string | undefined {
    const match = content.match(pattern);
    return match && match[1] ? match[1].trim() : undefined;
  }

  private reconstructHTML(parsed: ParsedHTML): string {
    // Simple reconstruction for pattern matching
    return `<html><head><title>${parsed.title}</title></head><body>${parsed.body}</body></html>`;
  }
}
