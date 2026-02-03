const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');

const PROTO_PATH = path.join(__dirname, '..', 'services', 'grpc', 'proto', 'fraud.proto');

const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
    keepCase: true,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true
});

const fraudProto = grpc.loadPackageDefinition(packageDefinition).fraud;

class FraudDetectionClient {
    constructor(address = 'localhost:50051') {
        this.client = new fraudProto.FraudDetectionService(
            address,
            grpc.credentials.createInsecure()
        );
    }

    analyzeClaim(request) {
        return new Promise((resolve, reject) => {
            this.client.AnalyzeClaim(request, (error, response) => {
                if (error) reject(error);
                else resolve(response);
            });
        });
    }

    checkEligibility(request) {
        return new Promise((resolve, reject) => {
            this.client.CheckEligibility(request, (error, response) => {
                if (error) reject(error);
                else resolve(response);
            });
        });
    }

    getCustomerFraudHistory(customerId, limit = 10) {
        return new Promise((resolve, reject) => {
            this.client.GetCustomerFraudHistory({ customer_id: customerId, limit }, (error, response) => {
                if (error) reject(error);
                else resolve(response);
            });
        });
    }

    subscribeToAlerts(subscriberId, riskLevels = ['HIGH'], minScore = 0.5, onAlert) {
        const call = this.client.StreamFraudAlerts({
            subscriber_id: subscriberId,
            risk_levels: riskLevels,
            min_fraud_score: minScore
        });

        call.on('data', (alert) => {
            if (onAlert) onAlert(alert);
            else console.log('Fraud Alert:', alert);
        });

        call.on('error', (error) => {
            console.error('Stream error:', error.message);
        });

        call.on('end', () => {
            console.log('Alert stream ended');
        });

        return call;
    }
}

async function demo() {
    const client = new FraudDetectionClient();

    console.log('=== gRPC Fraud Detection Client Demo ===\n');

    try {
        console.log('1. Analyzing claim...');
        const analysisResult = await client.analyzeClaim({
            claim_id: 'DEMO-001',
            customer_id: 'CUST-001',
            policy_number: 'POL-001',
            claim_type: 'HEALTH',
            claimed_amount: 5000,
            description: 'Medical expenses for treatment',
            customer_claim_count: 2,
            previous_claim_types: ['HEALTH']
        });
        console.log('Analysis Result:', JSON.stringify(analysisResult, null, 2));

        console.log('\n2. Checking eligibility...');
        const eligibilityResult = await client.checkEligibility({
            claim_id: 'DEMO-001',
            risk_level: analysisResult.risk_level,
            claimed_amount: 5000,
            fraud_score: analysisResult.fraud_score,
            high_risk_threshold: 10000
        });
        console.log('Eligibility Result:', JSON.stringify(eligibilityResult, null, 2));

        console.log('\n3. Getting customer fraud history...');
        const historyResult = await client.getCustomerFraudHistory('CUST-001', 5);
        console.log('Fraud History:', JSON.stringify(historyResult, null, 2));

    } catch (error) {
        console.error('Error:', error.message);
    }
}

module.exports = FraudDetectionClient;

if (require.main === module) {
    demo().catch(console.error);
}
