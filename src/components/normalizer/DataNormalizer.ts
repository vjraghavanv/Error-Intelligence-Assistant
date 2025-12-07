import * as crypto from 'crypto';
import {
  DataNormalizer,
  RawError,
  NormalizedError,
  StackFrame,
  ErrorLevel,
  ErrorContext,
  SourceType,
} from '../../types';

export class StandardDataNormalizer implements DataNormalizer {
  private errorCounter = 0;

  normalize(rawError: RawError): NormalizedError {
    const id = this.generateId();
    const message = this.normalizeMessage(rawError.message);
    const stackTrace = this.parseStackTrace(rawError.stackTrace);
    const timestamp = rawError.timestamp || new Date();
    const level = this.normalizeLevel(rawError.level);
    const sourceType = rawError.sourceType || SourceType.Unknown;
    const context = this.normalizeContext(rawError.context);
    const fingerprint = this.generateFingerprint(message, stackTrace, level);

    return {
      id,
      message,
      stackTrace,
      timestamp,
      level,
      sourceType,
      context,
      fingerprint,
    };
  }

  private generateId(): string {
    this.errorCounter++;
    return `error-${Date.now()}-${this.errorCounter}`;
  }

  private normalizeMessage(message: string): string {
    // Trim and clean up the message
    let normalized = message.trim();

    // Remove excessive whitespace
    normalized = normalized.replace(/\s+/g, ' ');

    // Limit length if too long
    if (normalized.length > 500) {
      normalized = normalized.substring(0, 497) + '...';
    }

    return normalized;
  }

  private parseStackTrace(stackTrace?: string): StackFrame[] {
    if (!stackTrace) {
      return [];
    }

    const frames: StackFrame[] = [];
    const lines = stackTrace.split('\n');

    for (const line of lines) {
      const frame = this.parseStackFrame(line);
      if (frame) {
        frames.push(frame);
      }
    }

    return frames;
  }

  private parseStackFrame(line: string): StackFrame | null {
    // JavaScript/TypeScript style: at functionName (file:line:column)
    const jsMatch = line.match(/at\s+(?:([^\s]+)\s+)?\(?([^:]+):(\d+):(\d+)\)?/);
    if (jsMatch) {
      return {
        function: jsMatch[1] || undefined,
        file: jsMatch[2],
        line: parseInt(jsMatch[3], 10),
        column: parseInt(jsMatch[4], 10),
      };
    }

    // Python style: File "file", line number
    const pyMatch = line.match(/File\s+"([^"]+)",\s+line\s+(\d+)/);
    if (pyMatch) {
      return {
        file: pyMatch[1],
        line: parseInt(pyMatch[2], 10),
      };
    }

    // Java style: at package.Class.method(File.java:line)
    const javaMatch = line.match(/at\s+([^\(]+)\(([^:]+):(\d+)\)/);
    if (javaMatch) {
      return {
        function: javaMatch[1],
        file: javaMatch[2],
        line: parseInt(javaMatch[3], 10),
      };
    }

    // Generic pattern: file:line:column
    const genericMatch = line.match(/([^:]+):(\d+)(?::(\d+))?/);
    if (genericMatch) {
      return {
        file: genericMatch[1].trim(),
        line: parseInt(genericMatch[2], 10),
        column: genericMatch[3] ? parseInt(genericMatch[3], 10) : undefined,
      };
    }

    return null;
  }

  private normalizeLevel(level?: string): ErrorLevel {
    if (!level) {
      return ErrorLevel.Error;
    }

    const lowerLevel = level.toLowerCase();

    if (lowerLevel.includes('fatal')) return ErrorLevel.Fatal;
    if (lowerLevel.includes('error') || lowerLevel.includes('err')) return ErrorLevel.Error;
    if (lowerLevel.includes('warn')) return ErrorLevel.Warning;
    if (lowerLevel.includes('info')) return ErrorLevel.Info;

    return ErrorLevel.Error;
  }

  private normalizeContext(context?: Record<string, any>): ErrorContext {
    if (!context) {
      return { metadata: {} };
    }

    return {
      environment: context.environment,
      component: context.component || context.testName,
      user: context.user || context.userId,
      request: context.request || context.requestId,
      metadata: context,
    };
  }

  private generateFingerprint(
    message: string,
    stackTrace: StackFrame[],
    level: ErrorLevel
  ): string {
    // Create a signature for grouping similar errors
    const messageSig = this.normalizeMessageForFingerprint(message);
    const stackSig = this.createStackSignature(stackTrace);
    const levelSig = level;

    const combined = `${messageSig}|${stackSig}|${levelSig}`;
    
    return crypto.createHash('sha256').update(combined).digest('hex').substring(0, 16);
  }

  private normalizeMessageForFingerprint(message: string): string {
    // Remove variable parts like IDs, timestamps, numbers
    let normalized = message;

    // Remove UUIDs
    normalized = normalized.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, 'UUID');
    
    // Remove numbers
    normalized = normalized.replace(/\b\d+\b/g, 'N');
    
    // Remove hex values
    normalized = normalized.replace(/0x[0-9a-f]+/gi, 'HEX');
    
    // Remove file paths
    normalized = normalized.replace(/[A-Za-z]:[\\\/][^\s]+/g, 'PATH');
    normalized = normalized.replace(/\/[^\s]+/g, 'PATH');
    
    // Remove URLs
    normalized = normalized.replace(/https?:\/\/[^\s]+/g, 'URL');

    return normalized.toLowerCase();
  }

  private createStackSignature(stackTrace: StackFrame[]): string {
    if (stackTrace.length === 0) {
      return 'no-stack';
    }

    // Use top 3 frames for signature (most relevant)
    const topFrames = stackTrace.slice(0, 3);
    
    const signature = topFrames
      .map(frame => {
        // Extract just the file name (not full path) and function
        const fileName = frame.file.split(/[\/\\]/).pop() || frame.file;
        const func = frame.function || 'anonymous';
        return `${fileName}:${func}`;
      })
      .join('|');

    return signature;
  }
}
