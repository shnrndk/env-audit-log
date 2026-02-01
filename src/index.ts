import { getCallerFile } from './utils/stack-parser';

// Store access logs: Variable -> Map<CallerPath, Count>
const accessLog = new Map<string, Map<string, number>>();

function logAccess(key: string) {
    const symbolKey = String(key);

    // IGNORE specific internal Node.js env reads if necessary, 
    // but the user asked for *every* read access.
    // We will log everything.

    const caller = getCallerFile();

    if (!accessLog.has(symbolKey)) {
        accessLog.set(symbolKey, new Map());
    }

    const keyLog = accessLog.get(symbolKey)!;
    const currentCount = keyLog.get(caller) || 0;
    keyLog.set(caller, currentCount + 1);
}

function printReport() {
    console.log('\n\n');
    console.log('===============================================================');
    console.log('🔐  ENV AUDIT LOG - Process Exit Report');
    console.log('===============================================================');

    if (accessLog.size === 0) {
        console.log('No environmental variable usage detected.');
    } else {
        // Transform map to a table-friendly format
        const tableData: Array<{ Variable: string; 'Accessed By': string; Frequency: number }> = [];

        for (const [key, callers] of accessLog.entries()) {
            for (const [caller, count] of callers.entries()) {
                tableData.push({
                    Variable: key,
                    'Accessed By': caller,
                    Frequency: count
                });
            }
        }

        // Sort by key for cleaner output
        tableData.sort((a, b) => a.Variable.localeCompare(b.Variable));

        console.table(tableData);
    }

    console.log('===============================================================\n');
}

export function init() {
    // Guard against multiple initializations
    if ((process.env as any).__isEnvAuditProxy) {
        return;
    }

    const originalEnv = process.env;

    // NOTE: We cannot simply spread ...originalEnv because process.env is a special object 
    // in Node.js that reflects the actual OS environment. 
    // We should proxy the actual process.env object or a copy that writes back?
    // Usually, process.env is an object. Proxying it directly works best to intercept specific property access.
    // However, replacing process.env is slightly tricky because it's a property on process.

    // The user requirement: "replace process.env with a Javascript Proxy".

    const envProxy = new Proxy(originalEnv, {
        get(target, prop, receiver) {
            // Create audit entry
            // We only care about string keys (env vars are strings)
            if (typeof prop === 'string') {
                // Avoid logging 'then', 'toJSON', 'inspect' etc if accessed by tools/loggers
                // But strict requirement says "every read access". 
                // We will log it. The user can filter later if it's noisy.
                // Note: accessing 'prototype' etc might be noisy. 
                // Let's stick to the core requirement.
                logAccess(prop);
            }

            // CRITICAL: Return the value, but NEVER log it.
            return Reflect.get(target, prop, receiver);
        }
    });

    // Replace process.env
    // process.env is a getter/setter on the process object in some node versions, 
    // or just a property.
    // Assignment might fail or simply assign properties.
    // Implementation note: In Node, process.env is a regular object reference. 
    // We can try to overwrite it.

    try {
        process.env = envProxy;
        // Mark as proxied to avoid double-init
        (process.env as any).__isEnvAuditProxy = true;
    } catch (e) {
        console.error('Failed to install env-audit-log proxy:', e);
    }

    // Setup exit handlers
    const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];

    signals.forEach(signal => {
        process.on(signal, () => {
            // We don't interfere with the exit, just print.
            // The process will exit naturally or by other handlers.
            // But usually we want to print before death.
            printReport();
            process.exit(0); // If we trapped the signal we might need to exit explicitly.
        });
    });

    process.on('exit', () => {
        printReport();
    });
}
