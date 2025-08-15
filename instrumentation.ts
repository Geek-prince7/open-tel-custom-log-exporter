import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { ExportResultCode } from '@opentelemetry/core';
import { NodeSDK } from '@opentelemetry/sdk-node';
import winston from 'winston';
import { OpenTelemetryTransportV3 } from '@opentelemetry/winston-transport';
import Module from 'module';
import { trace, SpanStatusCode } from '@opentelemetry/api';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';

// Custom formatter to include function name from call stack
const functionNameFormatter = winston.format((info) => {
  const stack = new Error().stack;
  if (stack) {
    const stackLines = stack.split('\n');
    // Skip the first few lines (Error, this formatter, winston internals)
    for (let i = 3; i < Math.min(stackLines.length, 10); i++) {
      const line = stackLines[i];
      // Skip internal winston and node_modules calls
      if (line && !line.includes('winston') && !line.includes('node_modules')) {
        // Parse the stack trace line which looks like:
        // "at functionName (/path/to/file.ts:123:45)" or
        // "at /path/to/file.ts:123:45"
        // The regex breaks down as:
        // at\s+ - Matches "at " at start of line
        // (?:(\w+(?:\.\w+)*)\s+\()? - Optionally captures function name like "foo" or "foo.bar" 
        // (?:.*[/\\])? - Skips the file path
        // ([^/\\:]+) - Captures the filename
        // :(\d+):\d+ - Captures the line number, ignores column number
        const match = line.match(/at\s+(?:(\w+(?:\.\w+)*)\s+\()?(?:.*[/\\])?([^/\\:]+):(\d+):\d+/);
        if (match) {
          const functionName = match[1] || 'anonymous'; // Use 'anonymous' if no function name
          const fileName = match[2];
          const lineNumber = match[3];
          info['functionName'] = functionName;
          info['location'] = `${fileName}:${lineNumber}`;
          break;
        }
      }
    }
  }
  return info;
});

const originalRequire = Module.prototype.require;

// Get tracer instance
const tracer = trace.getTracer('dice-game-app', '1.0.0');

// Function to wrap exports with tracing
function wrapExportsWithTracing(moduleExports, modulePath) {
  if (!moduleExports || typeof moduleExports !== 'object') {
    return moduleExports;
  }

  // Only instrument our own modules
  if (!modulePath.includes('/modules/') && !modulePath.includes('index.ts')) {
    return moduleExports;
  }

  const wrappedExports = {};
  
  for (const [key, value] of Object.entries(moduleExports)) {
    if (typeof value === 'function') {
      wrappedExports[key] = function(...args) {
        const span = tracer.startSpan(`${key}()`);
        
        try {
          const result = value.apply(this, args);
          
          // Handle async functions
          if (result && typeof result.then === 'function') {
            return result.then(
              (res) => {
                span.setStatus({ code: SpanStatusCode.OK });
                span.end();
                return res;
              },
              (error) => {
                span.recordException(error);
                span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
                span.end();
                throw error;
              }
            );
          } else {
            span.setStatus({ code: SpanStatusCode.OK });
            span.end();
            return result;
          }
        } catch (error) {
          span.recordException(error);
          span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
          span.end();
          throw error;
        }
      };
    } else {
      wrappedExports[key] = value;
    }
  }
  
  return wrappedExports;
}

// Override require to intercept module loading
Module.prototype.require = function(id) {
  const moduleExports = originalRequire.apply(this, arguments);
  
  if (this.filename && (this.filename.includes('/modules/') || this.filename.includes('index.ts'))) {
    return wrapExportsWithTracing(moduleExports, this.filename);
  }
  
  return moduleExports;
};

// Configure Winston logger with OpenTelemetry transport for automatic correlation
// The OpenTelemetryTransportV3 transport automatically:
// 1. Gets the current active span context from the OpenTelemetry trace context
// 2. Extracts traceId and spanId from the span context
// 3. Injects them into each log entry as attributes
// 4. This allows logs to be correlated with traces in observability platforms
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    functionNameFormatter(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.timestamp(),
        functionNameFormatter(),
        winston.format.json()
      )
    }),
    // OpenTelemetryTransportV3 automatically correlates logs with traces
    new OpenTelemetryTransportV3() 
  ],
});

// Intercept console.log to automatically add trace correlation
const originalConsoleLog = console.log;
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;

console.log = function() {
  const args = Array.prototype.slice.call(arguments);
  const message = args.join(' ');
  
  // Get function name from stack trace
  const stack = new Error().stack;
  let functionName = 'anonymous';
  let location = 'unknown';
  
  if (stack) {
    const stackLines = stack.split('\n');
    for (let i = 2; i < Math.min(stackLines.length, 8); i++) {
      const line = stackLines[i];
      if (line && !line.includes('winston') && !line.includes('node_modules')) {
        const match = line.match(/at\s+(?:(\w+(?:\.\w+)*)\s+\()?(?:.*[/\\])?([^/\\:]+):(\d+):\d+/);
        if (match) {
          functionName = match[1] || 'anonymous';
          const fileName = match[2];
          const lineNumber = match[3];
          location = `${fileName}:${lineNumber}`;
          break;
        }
      }
    }
  }
  
  // Get current span context for correlation
  const activeSpan = trace.getActiveSpan();
  const spanContext = activeSpan?.spanContext();
  
  logger.info(message, { 
    functionName, 
    location,
    traceId: spanContext?.traceId,
    spanId: spanContext?.spanId
  });
};

console.error = function() {
  const args = Array.prototype.slice.call(arguments);
  const message = args.join(' ');
  
  // Get function name from stack trace
  const stack = new Error().stack;
  let functionName = 'anonymous';
  let location = 'unknown';
  
  if (stack) {
    const stackLines = stack.split('\n');
    for (let i = 2; i < Math.min(stackLines.length, 8); i++) {
      const line = stackLines[i];
      if (line && !line.includes('winston') && !line.includes('node_modules')) {
        const match = line.match(/at\s+(?:(\w+(?:\.\w+)*)\s+\()?(?:.*[/\\])?([^/\\:]+):(\d+):\d+/);
        if (match) {
          functionName = match[1] || 'anonymous';
          const fileName = match[2];
          const lineNumber = match[3];
          location = `${fileName}:${lineNumber}`;
          break;
        }
      }
    }
  }
  
  // Get current span context for correlation
  const activeSpan = trace.getActiveSpan();
  const spanContext = activeSpan?.spanContext();
  
  logger.error(message, { 
    functionName, 
    location,
    traceId: spanContext?.traceId,
    spanId: spanContext?.spanId
  });
};

console.warn = function() {
  const args = Array.prototype.slice.call(arguments);
  const message = args.join(' ');
  
  // Get function name from stack trace
  const stack = new Error().stack;
  let functionName = 'anonymous';
  let location = 'unknown';
  
  if (stack) {
    const stackLines = stack.split('\n');
    for (let i = 2; i < Math.min(stackLines.length, 8); i++) {
      const line = stackLines[i];
      if (line && !line.includes('winston') && !line.includes('node_modules')) {
        const match = line.match(/at\s+(?:(\w+(?:\.\w+)*)\s+\()?(?:.*[/\\])?([^/\\:]+):(\d+):\d+/);
        if (match) {
          functionName = match[1] || 'anonymous';
          const fileName = match[2];
          const lineNumber = match[3];
          location = `${fileName}:${lineNumber}`;
          break;
        }
      }
    }
  }
  
  // Get current span context for correlation
  const activeSpan = trace.getActiveSpan();
  const spanContext = activeSpan?.spanContext();
  
  logger.warn(message, { 
    functionName, 
    location,
    traceId: spanContext?.traceId,
    spanId: spanContext?.spanId
  });
};

class CustomConsoleSpanExporter {
  export(spans, resultCallback) {
    for (const span of spans) {
      const parentSpanId = span.parentSpanContext?.spanId || '';
      const duration = (span.endTime[0] - span.startTime[0]) * 1000 + (span.endTime[1] - span.startTime[1]) / 1000000;
      const statusCode = span.attributes?.['http.status_code'] || '';

          
      const customSpanData = {
        traceId: span.spanContext().traceId,
        spanId: span.spanContext().spanId,
        parentSpanId: parentSpanId,
        name: span.name,
        startTime: new Date(span.startTime[0] * 1000 + span.startTime[1] / 1000000).toISOString(),
        duration: `${duration.toFixed(2)}ms`,
        statusCode: statusCode,
        httpAttributes: {
          method: span.attributes?.['http.method'] || '',
          url: span.attributes?.['http.url'] || span.attributes?.['http.target'] || '',
          route: span.attributes?.['http.route'] || '',
          userAgent: span.attributes?.['http.user_agent'] || ''
        }
      };
      
      // Removed console.log to prevent mixing instrumentation logs with application logs
      
      // Log span data with Winston for trace correlation
      logger.info('Span completed', {
        traceId: customSpanData.traceId,
        spanId: customSpanData.spanId,
        parentSpanId: customSpanData.parentSpanId,
        spanName: customSpanData.name,
        duration: customSpanData.duration,
        statusCode: customSpanData.statusCode,
        httpMethod: customSpanData.httpAttributes.method,
        httpUrl: customSpanData.httpAttributes.url,
        httpRoute: customSpanData.httpAttributes.route
      });
    }
    resultCallback({ code: ExportResultCode.SUCCESS });
  }
  

  shutdown() {
    return Promise.resolve();
  }
}

const sdk = new NodeSDK({
  traceExporter: new OTLPTraceExporter({
    url: 'http://localhost:3000/v1/traces',
  }),
  instrumentations: [getNodeAutoInstrumentations()],
});

sdk.start();

