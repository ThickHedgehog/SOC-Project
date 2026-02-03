const axios = require('axios');
const soap = require('soap');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');

const SERVICES = {
    REST: process.env.REST_URL || 'http://localhost:3001',
    SOAP: process.env.SOAP_URL || 'http://localhost:3002/identity?wsdl',
    GRPC: process.env.GRPC_URL || 'localhost:50051',
    GRAPHQL: process.env.GRAPHQL_URL || 'http://localhost:4000/graphql'
};

const PROTO_PATH = path.join(__dirname, '..', 'services', 'grpc', 'proto', 'fraud.proto');
const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
    keepCase: true,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true
});
const fraudProto = grpc.loadPackageDefinition(packageDefinition).fraud;

class WorkflowOrchestrator {
    constructor() {
        this.soapClient = null;
        this.grpcClient = null;
    }

    async initialize() {
        console.log('='.repeat(60));
        console.log('  INSURANCE CLAIM PROCESSING WORKFLOW ORCHESTRATOR');
        console.log('='.repeat(60));
        console.log('\nInitializing service connections...\n');

        try {
            this.soapClient = await soap.createClientAsync(SERVICES.SOAP);
            console.log('✓ SOAP Client connected');
        } catch (error) {
            console.log('✗ SOAP Client failed:', error.message);
        }

        try {
            this.grpcClient = new fraudProto.FraudDetectionService(
                SERVICES.GRPC,
                grpc.credentials.createInsecure()
            );
            console.log('✓ gRPC Client connected');
        } catch (error) {
            console.log('✗ gRPC Client failed:', error.message);
        }

        console.log('✓ REST Client ready');
        console.log('✓ GraphQL Client ready');
        console.log('\n' + '='.repeat(60) + '\n');
    }

    async processClaimWorkflow(claimData) {
        console.log('\n' + '═'.repeat(60));
        console.log('  STARTING NEW CLAIM WORKFLOW');
        console.log('═'.repeat(60));
        console.log(`Customer: ${claimData.customerName}`);
        console.log(`Policy: ${claimData.policyNumber}`);
        console.log(`Type: ${claimData.claimType}`);
        console.log(`Amount: $${claimData.claimedAmount}`);
        console.log('═'.repeat(60) + '\n');

        let workflowResult = {
            success: false,
            claimId: null,
            finalStatus: null,
            steps: [],
            totalTime: 0,
            error: null
        };

        const startTime = Date.now();

        try {
            console.log('\n▶ STEP 1: Claim Submission [REST API]');
            console.log('─'.repeat(50));

            const submissionResult = await this.submitClaim(claimData);
            workflowResult.steps.push({ step: 'Claim Submission', result: submissionResult });

            if (!submissionResult.success) {
                throw new Error('Claim submission failed');
            }

            const claimId = submissionResult.data.id;
            workflowResult.claimId = claimId;
            console.log(`✓ Claim submitted: ${claimId}`);

            console.log('\n▶ STEP 2: Identity Verification [SOAP Service]');
            console.log('─'.repeat(50));

            const identityResult = await this.verifyIdentity({
                customerId: claimData.customerId,
                customerName: claimData.customerName,
                claimId: claimId
            });
            workflowResult.steps.push({ step: 'Identity Verification', result: identityResult });

            console.log('\n  ⬡ XOR GATE: Identity Verification Check');
            if (!identityResult.verified) {
                console.log('  ✗ Identity verification FAILED');
                await this.sendNotification(claimId, 'EMAIL', `Your claim ${claimId} was rejected: Identity verification failed.`);
                workflowResult.finalStatus = 'IDENTITY_FAILED';
                workflowResult.success = false;
                workflowResult.totalTime = Date.now() - startTime;
                return workflowResult;
            }
            console.log('  ✓ Identity VERIFIED - continuing workflow');

            console.log('\n▶ STEP 3: Policy Validation [REST API]');
            console.log('─'.repeat(50));

            const policyResult = await this.validatePolicy({
                policyNumber: claimData.policyNumber,
                claimType: claimData.claimType,
                claimedAmount: claimData.claimedAmount
            });
            workflowResult.steps.push({ step: 'Policy Validation', result: policyResult });

            console.log('\n  ⬡ XOR GATE: Policy Validation Check');
            if (!policyResult.valid) {
                console.log(`  ✗ Policy validation FAILED: ${policyResult.reason}`);
                await this.sendNotification(claimId, 'EMAIL', `Your claim ${claimId} was rejected: ${policyResult.reason}`);
                workflowResult.finalStatus = 'POLICY_INVALID';
                workflowResult.success = false;
                workflowResult.totalTime = Date.now() - startTime;
                return workflowResult;
            }
            console.log('  ✓ Policy VALID - continuing workflow');

            console.log('\n▶ STEP 4: Fraud Detection [gRPC Service]');
            console.log('─'.repeat(50));

            const fraudResult = await this.analyzeFraud({
                claimId: claimId,
                customerId: claimData.customerId,
                policyNumber: claimData.policyNumber,
                claimType: claimData.claimType,
                claimedAmount: claimData.claimedAmount,
                description: claimData.description
            });
            workflowResult.steps.push({ step: 'Fraud Detection', result: fraudResult });

            console.log(`  Risk Level: ${fraudResult.risk_level}`);
            console.log(`  Fraud Score: ${fraudResult.fraud_score?.toFixed(2)}`);

            console.log('\n▶ STEP 5: Eligibility & Rule Evaluation [gRPC Service]');
            console.log('─'.repeat(50));

            const eligibilityResult = await this.checkEligibility({
                claimId: claimId,
                riskLevel: fraudResult.risk_level,
                claimedAmount: claimData.claimedAmount,
                fraudScore: fraudResult.fraud_score
            });
            workflowResult.steps.push({ step: 'Eligibility Check', result: eligibilityResult });

            console.log('\n  ⬡ XOR GATE: Eligibility Decision');
            if (eligibilityResult.decision === 'REJECTED') {
                console.log(`  ✗ Eligibility REJECTED: ${eligibilityResult.reason}`);
                await this.sendNotification(claimId, 'EMAIL', `Your claim ${claimId} was rejected: ${eligibilityResult.reason}`);
                workflowResult.finalStatus = 'ELIGIBILITY_FAILED';
                workflowResult.success = false;
                workflowResult.totalTime = Date.now() - startTime;
                return workflowResult;
            }
            console.log(`  ✓ Eligibility: ${eligibilityResult.decision}`);

            console.log('\n▶ STEP 6: Document Review [REST API]');
            console.log('─'.repeat(50));
            console.log('  ⊕ AND GATE: Processing documents in parallel');

            const documents = [
                { type: 'medical_report', name: 'medical_report.pdf' },
                { type: 'id_proof', name: 'id_card.pdf' },
                { type: 'claim_form', name: 'claim_form_signed.pdf' }
            ];

            const documentResult = await this.reviewDocuments(claimId, documents);
            workflowResult.steps.push({ step: 'Document Review', result: documentResult });

            console.log('\n  ⬡ XOR GATE: Document Review Decision');
            if (!documentResult.approved) {
                console.log(`  ✗ Document review FAILED: ${documentResult.reason}`);
                await this.sendNotification(claimId, 'EMAIL', `Your claim ${claimId} requires additional documents: ${documentResult.missingDocuments?.join(', ')}`);
                workflowResult.finalStatus = 'DOCUMENTS_REJECTED';
                workflowResult.success = false;
                workflowResult.totalTime = Date.now() - startTime;
                return workflowResult;
            }
            console.log('  ✓ All documents APPROVED');

            console.log('\n▶ STEP 7: Expert Assessment [REST API]');
            console.log('─'.repeat(50));
            console.log('  ⊖ OR GATE: Expert or automated review');

            let expertResult;
            if (eligibilityResult.decision === 'MANUAL_REVIEW') {
                console.log('  → Manual expert review required');
                expertResult = await this.getExpertAssessment(claimId);
            } else {
                console.log('  → Automated assessment (low risk)');
                expertResult = {
                    decision: 'APPROVED',
                    comments: 'Auto-approved based on low risk assessment'
                };
            }
            workflowResult.steps.push({ step: 'Expert Assessment', result: expertResult });

            console.log('\n  ⬡ XOR GATE: Expert Decision');
            if (expertResult.decision === 'REJECTED') {
                console.log(`  ✗ Expert REJECTED: ${expertResult.comments}`);
                await this.sendNotification(claimId, 'EMAIL', `Your claim ${claimId} was rejected after expert review.`);
                workflowResult.finalStatus = 'REJECTED';
                workflowResult.success = false;
                workflowResult.totalTime = Date.now() - startTime;
                return workflowResult;
            }
            console.log(`  ✓ Expert decision: ${expertResult.decision}`);

            console.log('\n▶ STEP 8: Compensation Calculation [REST API]');
            console.log('─'.repeat(50));

            const compensationResult = await this.calculateCompensation(claimId);
            workflowResult.steps.push({ step: 'Compensation Calculation', result: compensationResult });

            console.log(`  Claimed Amount: $${compensationResult.claimedAmount}`);
            console.log(`  Deductible: $${compensationResult.deductible}`);
            console.log(`  Approved Amount: $${compensationResult.approvedAmount}`);

            console.log('\n▶ STEP 9: Payment Authorization [REST API]');
            console.log('─'.repeat(50));

            const paymentResult = await this.authorizePayment(claimId);
            workflowResult.steps.push({ step: 'Payment Authorization', result: paymentResult });

            console.log('\n  ⬡ XOR GATE: Payment Authorization Check');
            if (!paymentResult.authorized) {
                console.log(`  ✗ Payment authorization FAILED`);
                await this.sendNotification(claimId, 'EMAIL', `Payment for claim ${claimId} failed. We will retry shortly.`);
                workflowResult.finalStatus = 'PAYMENT_FAILED';
                workflowResult.success = false;
                workflowResult.totalTime = Date.now() - startTime;
                return workflowResult;
            }
            console.log(`  ✓ Payment AUTHORIZED: ${paymentResult.transactionId}`);

            console.log('\n▶ STEP 10: Complete Claim & Notification [REST API]');
            console.log('─'.repeat(50));

            await this.completeClaim(claimId);

            await this.sendNotification(claimId, 'BOTH', 
                `Great news! Your claim ${claimId} has been approved and processed. ` +
                `Amount: $${compensationResult.approvedAmount}. ` +
                `Transaction ID: ${paymentResult.transactionId}`
            );

            workflowResult.finalStatus = 'COMPLETED';
            workflowResult.success = true;

            console.log('\n▶ FINAL: Track Claim Status [GraphQL API]');
            console.log('─'.repeat(50));

            const trackingResult = await this.trackClaim(claimId);
            workflowResult.steps.push({ step: 'Claim Tracking', result: trackingResult });

            console.log(`  Final Status: ${trackingResult?.status}`);
            console.log(`  History Entries: ${trackingResult?.history?.length || 0}`);

        } catch (error) {
            workflowResult.error = error.message;
            console.error('\n✗ WORKFLOW ERROR:', error.message);
        }

        workflowResult.totalTime = Date.now() - startTime;

        console.log('\n' + '═'.repeat(60));
        console.log('  WORKFLOW COMPLETED');
        console.log('═'.repeat(60));
        console.log(`  Claim ID: ${workflowResult.claimId}`);
        console.log(`  Final Status: ${workflowResult.finalStatus}`);
        console.log(`  Success: ${workflowResult.success}`);
        console.log(`  Total Time: ${workflowResult.totalTime}ms`);
        console.log(`  Steps Completed: ${workflowResult.steps.length}`);
        console.log('═'.repeat(60) + '\n');

        return workflowResult;
    }

    async submitClaim(claimData) {
        const response = await axios.post(`${SERVICES.REST}/api/claims`, claimData);
        return response.data;
    }

    async verifyIdentity(data) {
        if (!this.soapClient) {
            console.log('  (SOAP simulation - client not available)');
            return {
                verified: Math.random() > 0.2,
                verificationId: `VER-${Date.now()}`,
                message: 'Simulated verification'
            };
        }

        try {
            const result = await this.soapClient.VerifyIdentityAsync(data);
            return result[0];
        } catch (error) {
            console.log('  SOAP call failed, using simulation');
            return {
                verified: Math.random() > 0.2,
                verificationId: `VER-${Date.now()}`,
                message: 'Simulated verification'
            };
        }
    }

    async validatePolicy(data) {
        const response = await axios.post(`${SERVICES.REST}/api/policies/validate`, data);
        return response.data;
    }

    async analyzeFraud(data) {
        return new Promise((resolve, reject) => {
            if (!this.grpcClient) {
                console.log('  (gRPC simulation - client not available)');
                const score = Math.random();
                resolve({
                    claim_id: data.claimId,
                    risk_level: score > 0.6 ? 'HIGH' : score > 0.3 ? 'MEDIUM' : 'LOW',
                    fraud_score: score,
                    recommendation: 'Simulated analysis'
                });
                return;
            }

            this.grpcClient.AnalyzeClaim({
                claim_id: data.claimId,
                customer_id: data.customerId,
                policy_number: data.policyNumber,
                claim_type: data.claimType,
                claimed_amount: data.claimedAmount,
                description: data.description,
                customer_claim_count: 0,
                previous_claim_types: []
            }, (error, response) => {
                if (error) {
                    console.log('  gRPC call failed, using simulation');
                    const score = Math.random();
                    resolve({
                        claim_id: data.claimId,
                        risk_level: score > 0.6 ? 'HIGH' : score > 0.3 ? 'MEDIUM' : 'LOW',
                        fraud_score: score,
                        recommendation: 'Simulated analysis'
                    });
                } else {
                    resolve(response);
                }
            });
        });
    }

    async checkEligibility(data) {
        return new Promise((resolve, reject) => {
            if (!this.grpcClient) {
                console.log('  (gRPC simulation - client not available)');
                resolve({
                    claim_id: data.claimId,
                    eligible: data.riskLevel !== 'HIGH',
                    decision: data.riskLevel === 'HIGH' ? 'REJECTED' : data.riskLevel === 'MEDIUM' ? 'MANUAL_REVIEW' : 'APPROVED',
                    reason: 'Simulated eligibility check'
                });
                return;
            }

            this.grpcClient.CheckEligibility({
                claim_id: data.claimId,
                risk_level: data.riskLevel,
                claimed_amount: data.claimedAmount,
                fraud_score: data.fraudScore,
                high_risk_threshold: 10000
            }, (error, response) => {
                if (error) {
                    console.log('  gRPC call failed, using simulation');
                    resolve({
                        claim_id: data.claimId,
                        eligible: data.riskLevel !== 'HIGH',
                        decision: data.riskLevel === 'HIGH' ? 'REJECTED' : 'APPROVED',
                        reason: 'Simulated eligibility check'
                    });
                } else {
                    resolve(response);
                }
            });
        });
    }

    async reviewDocuments(claimId, documents) {
        const response = await axios.post(`${SERVICES.REST}/api/documents/review`, {
            claimId,
            documents
        });
        return response.data;
    }

    async getExpertAssessment(claimId) {
        const response = await axios.post(`${SERVICES.REST}/api/expert/assess`, {
            claimId,
            expertId: 'EXP-AUTO'
        });
        return response.data;
    }

    async calculateCompensation(claimId) {
        const response = await axios.post(`${SERVICES.REST}/api/compensation/calculate`, {
            claimId
        });
        return response.data;
    }

    async authorizePayment(claimId) {
        const response = await axios.post(`${SERVICES.REST}/api/payment/authorize`, {
            claimId
        });
        return response.data;
    }

    async completeClaim(claimId) {
        const response = await axios.post(`${SERVICES.REST}/api/claims/${claimId}/complete`);
        return response.data;
    }

    async sendNotification(claimId, type, message) {
        const response = await axios.post(`${SERVICES.REST}/api/notification/send`, {
            claimId,
            notificationType: type,
            message
        });
        return response.data;
    }

    async trackClaim(claimId) {
        try {
            const response = await axios.post(SERVICES.GRAPHQL, {
                query: `
                    query TrackClaim($id: ID!) {
                        trackClaim(id: $id) {
                            id
                            status
                            claimedAmount
                            approvedAmount
                            history {
                                timestamp
                                status
                                message
                                service
                            }
                        }
                    }
                `,
                variables: { id: claimId }
            });
            return response.data?.data?.trackClaim;
        } catch (error) {
            console.log('  GraphQL query failed');
            return null;
        }
    }
}

async function main() {
    const orchestrator = new WorkflowOrchestrator();
    await orchestrator.initialize();

    console.log('Waiting for services to start...');
    await new Promise(resolve => setTimeout(resolve, 3000));

    const sampleClaims = [
        {
            customerId: 'CUST-001',
            customerName: 'John Doe',
            customerEmail: 'john.doe@email.com',
            customerPhone: '+1-555-0101',
            policyNumber: 'POL-001',
            claimType: 'HEALTH',
            claimedAmount: 5000,
            description: 'Hospital expenses for emergency surgery and post-operative care'
        },
        {
            customerId: 'CUST-002',
            customerName: 'Jane Smith',
            customerEmail: 'jane.smith@email.com',
            customerPhone: '+1-555-0102',
            policyNumber: 'POL-002',
            claimType: 'AUTO',
            claimedAmount: 15000,
            description: 'Vehicle damage from collision, requires full repair'
        },
        {
            customerId: 'CUST-003',
            customerName: 'Bob Johnson',
            customerEmail: 'bob.johnson@email.com',
            customerPhone: '+1-555-0103',
            policyNumber: 'POL-003',
            claimType: 'HOME',
            claimedAmount: 25000,
            description: 'Water damage to property from pipe burst'
        }
    ];

    console.log('\n\n' + '█'.repeat(60));
    console.log('  PROCESSING SAMPLE CLAIM');
    console.log('█'.repeat(60));

    const result = await orchestrator.processClaimWorkflow(sampleClaims[0]);
    
    console.log('\n\nWorkflow Result Summary:');
    console.log(JSON.stringify(result, null, 2));
}

module.exports = { WorkflowOrchestrator };

if (require.main === module) {
    main().catch(console.error);
}
