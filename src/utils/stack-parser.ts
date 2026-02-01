export function getCallerFile(): string {
    const originalPrepareStackTrace = Error.prepareStackTrace;
    const originalStackTraceLimit = Error.stackTraceLimit;

    try {
        const err = new Error();
        // We want to see enough frames to ignore ours and find the user's
        Error.stackTraceLimit = 15;

        // Custom prepareStackTrace to get structured stack traces
        Error.prepareStackTrace = (_, stack) => stack;

        const stack = err.stack as unknown as NodeJS.CallSite[];

        // Iterate to find the first frame that isn't part of our library
        for (const frame of stack) {
            const fileName = frame.getFileName();
            if (!fileName) continue;

            // Skip Node.js internals (usually no / or start with internal/)
            // Some envs return absolute paths for everything.
            // We'll trust that our library creates frames we want to skip.

            // Skip this file
            if (fileName.includes('stack-parser')) continue;

            // Skip entry point (src/index.ts or dist/index.js)
            // We look for 'index.ts' or 'index.js' in the path ending
            // A robust check: if it ends with /src/index.ts or /dist/index.js
            if (fileName.match(/[\/\\](src|dist)[\/\\]index\.(ts|js)$/)) continue;

            // Also skip just 'index.ts' if it matches our package context roughly
            // (Simpler: if it contains 'env-call-monitor/src' or 'env-call-monitor/dist')
            if (fileName.includes('env-call-monitor/src') || fileName.includes('env-call-monitor/dist')) {
                if (fileName.includes('index') || fileName.includes('stack-parser')) continue;
            }

            // If we got here, it's likely the caller
            const line = frame.getLineNumber();
            const column = frame.getColumnNumber();
            const cleanFileName = fileName.replace('file://', '');
            return `${cleanFileName}:${line}:${column}`;
        }

        return 'unknown';

    } catch (e) {
        return 'unknown (error parsing stack)';
    } finally {
        // Restore originals
        Error.prepareStackTrace = originalPrepareStackTrace;
        Error.stackTraceLimit = originalStackTraceLimit;
    }
}
