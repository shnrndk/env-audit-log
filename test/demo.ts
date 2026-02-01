import { init } from '../src/index';

// Initialize the audit log at the very top
init();

console.log('🔒 Demo started. Simulating access...');

// Simulate legitimate access
function databaseConnector() {
    const dbHost = process.env.DB_HOST || 'localhost';
    // Just to silence unused var warning
    if (!dbHost) process.exit(1);
}

// Simulate malicious access
function maliciousPlugin() {
    // This pretends to be a library stealing keys
    // We wrap it in an eval or calling from another function to make the stack interesting,
    // but a direct read is enough to test the path.
    const secret = process.env.AWS_SECRET_KEY;
    const another = process.env.STRIPE_API_KEY;
}

// Set some fake env vars so we don't get undefined (optional, proxy works anyway)
process.env.DB_HOST = '127.0.0.1';
process.env.AWS_SECRET_KEY = 'super-secret';
process.env.STRIPE_API_KEY = 'sk_test_123';

databaseConnector();
maliciousPlugin();
// Access again to test frequency count
maliciousPlugin();

console.log('✅ Simulation complete. Exiting to trigger report...');
// Explicit exit to trigger the report immediately
process.exit(0);
