const { spawn } = require('child_process');
const path = require('path');

const services = [
    { name: 'REST API', script: 'src/services/rest/server.js', port: 3001 },
    { name: 'SOAP Service', script: 'src/services/soap/server.js', port: 3002 },
    { name: 'gRPC Service', script: 'src/services/grpc/server.js', port: 50051 },
    { name: 'GraphQL API', script: 'src/services/graphql/server.js', port: 4000 }
];

console.log('═'.repeat(60));
console.log('  STARTING INSURANCE CLAIM PROCESSING SERVICES');
console.log('═'.repeat(60));
console.log('');

const processes = [];

services.forEach((service, index) => {
    setTimeout(() => {
        console.log(`Starting ${service.name} on port ${service.port}...`);
        
        const proc = spawn('node', [service.script], {
            stdio: 'inherit',
            cwd: process.cwd()
        });

        proc.on('error', (err) => {
            console.error(`Failed to start ${service.name}:`, err);
        });

        processes.push(proc);
    }, index * 1000);
});

process.on('SIGINT', () => {
    console.log('\n\nShutting down all services...');
    processes.forEach(proc => proc.kill());
    process.exit(0);
});

console.log('\nPress Ctrl+C to stop all services\n');
console.log('═'.repeat(60));
