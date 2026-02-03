const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');
const { ClaimDatabase, ClaimStatus, FraudRiskLevel } = require('../../models/claim');

const PORT = process.env.GRPC_PORT || 50051;

const PROTO_PATH = path.join(__dirname, 'proto', 'fraud.proto');
const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
    keepCase: true,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true
});

const fraudProto = grpc.loadPackageDefinition(packageDefinition).fraud;

const fraudHistory = new Map();
const alertSubscribers = new Map();

const FRAUD_INDICATORS = [
    { type: 'HIGH_AMOUNT', description: 'Claimed amount significantly higher than average', weight: 0.25, threshold: 10000 },
    { type: 'FREQUENT_CLAIMS', description: 'Multiple claims in short period', weight: 0.20, threshold: 3 },
    { type: 'NEW_POLICY', description: 'Claim submitted shortly after policy activation', weight: 0.15, threshold: 30 },
    { type: 'VAGUE_DESCRIPTION', description: 'Claim description lacks detail', weight: 0.15, threshold: 20 },
    { type: 'PREVIOUS_FRAUD', description: 'Customer has previous high-risk claims', weight: 0.25, threshold: 1 }
];

const BUSINESS_RULES = [
    { id: 'RULE_001', name: 'High Risk Amount Rejection', description: 'Reject high-risk claims above threshold amount' },
    { id: 'RULE_002', name: 'Medium Risk Review', description: 'Flag medium-risk claims for manual review' },
    { id: 'RULE_003', name: 'Low Risk Auto-Approve', description: 'Auto-approve low-risk claims' },
    { id: 'RULE_004', name: 'Score Threshold', description: 'Reject claims with fraud score above 0.8' }
];

function calculateFraudScore(request) {
    let score = 0;
    const triggeredIndicators = [];
    
    FRAUD_INDICATORS.forEach(indicator => {
        let triggered = false;
        
        switch (indicator.type) {
            case 'HIGH_AMOUNT':
                triggered = request.claimed_amount > indicator.threshold;
                break;
            case 'FREQUENT_CLAIMS':
                triggered = request.customer_claim_count >= indicator.threshold;
                break;
            case 'NEW_POLICY':
                triggered = Math.random() < 0.3;
                break;
            case 'VAGUE_DESCRIPTION':
                triggered = !request.description || request.description.length < indicator.threshold;
                break;
            case 'PREVIOUS_FRAUD':
                const history = getCustomerHistory(request.customer_id);
                triggered = history.some(h => h.risk_level === 'HIGH');
                break;
        }
        
        if (triggered) {
            score += indicator.weight;
        }
        
        triggeredIndicators.push({
            indicator_type: indicator.type,
            description: indicator.description,
            weight: indicator.weight,
            triggered
        });
    });
    
    score += (Math.random() * 0.1);
    score = Math.min(1.0, Math.max(0.0, score));
    
    return { score, indicators: triggeredIndicators };
}

function determineRiskLevel(score) {
    if (score >= 0.6) return 'HIGH';
    if (score >= 0.3) return 'MEDIUM';
    return 'LOW';
}

function getCustomerHistory(customerId) {
    return Array.from(fraudHistory.values())
        .filter(h => h.customer_id === customerId)
        .sort((a, b) => new Date(b.analyzed_at) - new Date(a.analyzed_at));
}

function broadcastAlert(alert) {
    alertSubscribers.forEach((callback, subscriberId) => {
        try {
            callback(alert);
        } catch (error) {
            console.error(`[gRPC] Error broadcasting to ${subscriberId}:`, error);
        }
    });
}

const serviceImplementation = {
    AnalyzeClaim: (call, callback) => {
        const request = call.request;
        console.log(`[gRPC] AnalyzeClaim called for claim: ${request.claim_id}`);
        
        try {
            const { score, indicators } = calculateFraudScore(request);
            const riskLevel = determineRiskLevel(score);
            
            let recommendation;
            switch (riskLevel) {
                case 'HIGH':
                    recommendation = 'Recommend rejection or thorough manual investigation';
                    break;
                case 'MEDIUM':
                    recommendation = 'Recommend additional document verification';
                    break;
                default:
                    recommendation = 'Proceed with standard processing';
            }
            
            const analysisId = `FRAUD-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
            const analyzedAt = new Date().toISOString();
            
            const historyEntry = {
                claim_id: request.claim_id,
                customer_id: request.customer_id,
                risk_level: riskLevel,
                fraud_score: score,
                analyzed_at: analyzedAt
            };
            fraudHistory.set(analysisId, historyEntry);
            
            const claim = ClaimDatabase.findById(request.claim_id);
            if (claim) {
                claim.fraudRiskLevel = riskLevel;
                claim.addHistoryEntry(
                    ClaimStatus.FRAUD_CHECKED,
                    `Fraud analysis complete. Risk: ${riskLevel}, Score: ${score.toFixed(2)}`,
                    'FraudDetectionService'
                );
                ClaimDatabase.save(claim);
            }
            
            if (riskLevel === 'HIGH' || score > 0.7) {
                const alert = {
                    alert_id: `ALERT-${Date.now()}`,
                    claim_id: request.claim_id,
                    customer_id: request.customer_id,
                    risk_level: riskLevel,
                    fraud_score: score,
                    message: `High fraud risk detected for claim ${request.claim_id}`,
                    timestamp: analyzedAt
                };
                broadcastAlert(alert);
            }
            
            console.log(`[gRPC] Fraud analysis for ${request.claim_id}: ${riskLevel} (${score.toFixed(2)})`);
            
            callback(null, {
                claim_id: request.claim_id,
                risk_level: riskLevel,
                fraud_score: score,
                indicators,
                recommendation,
                analysis_id: analysisId,
                analyzed_at: analyzedAt
            });
        } catch (error) {
            console.error('[gRPC] Error in AnalyzeClaim:', error);
            callback({
                code: grpc.status.INTERNAL,
                message: error.message
            });
        }
    },
    
    CheckEligibility: (call, callback) => {
        const request = call.request;
        console.log(`[gRPC] CheckEligibility called for claim: ${request.claim_id}`);
        
        try {
            const appliedRules = [];
            let eligible = true;
            let decision = 'APPROVED';
            let reason = '';
            
            const highRiskThreshold = request.high_risk_threshold || 5000;
            
            if (request.risk_level === 'HIGH' && request.claimed_amount > highRiskThreshold) {
                eligible = false;
                decision = 'REJECTED';
                reason = `High-risk claim exceeds threshold amount of $${highRiskThreshold}`;
                appliedRules.push(BUSINESS_RULES[0].id);
            }
            
            else if (request.risk_level === 'MEDIUM') {
                decision = 'MANUAL_REVIEW';
                reason = 'Medium-risk claim requires manual review';
                appliedRules.push(BUSINESS_RULES[1].id);
            }
            
            else if (request.risk_level === 'LOW') {
                decision = 'APPROVED';
                reason = 'Low-risk claim eligible for automatic processing';
                appliedRules.push(BUSINESS_RULES[2].id);
            }
            
            if (request.fraud_score > 0.8) {
                eligible = false;
                decision = 'REJECTED';
                reason = 'Fraud score exceeds maximum threshold';
                appliedRules.push(BUSINESS_RULES[3].id);
            }
            
            const claim = ClaimDatabase.findById(request.claim_id);
            if (claim) {
                const status = eligible ? ClaimStatus.ELIGIBILITY_PASSED : ClaimStatus.ELIGIBILITY_FAILED;
                claim.addHistoryEntry(status, reason, 'EligibilityService');
                ClaimDatabase.save(claim);
            }
            
            console.log(`[gRPC] Eligibility for ${request.claim_id}: ${decision}`);
            
            callback(null, {
                claim_id: request.claim_id,
                eligible,
                decision,
                reason,
                applied_rules: appliedRules,
                evaluated_at: new Date().toISOString()
            });
        } catch (error) {
            console.error('[gRPC] Error in CheckEligibility:', error);
            callback({
                code: grpc.status.INTERNAL,
                message: error.message
            });
        }
    },
    
    GetCustomerFraudHistory: (call, callback) => {
        const request = call.request;
        console.log(`[gRPC] GetCustomerFraudHistory called for: ${request.customer_id}`);
        
        try {
            let history = getCustomerHistory(request.customer_id);
            
            if (request.limit > 0) {
                history = history.slice(0, request.limit);
            }
            
            const avgScore = history.length > 0
                ? history.reduce((sum, h) => sum + h.fraud_score, 0) / history.length
                : 0;
            
            callback(null, {
                customer_id: request.customer_id,
                total_analyses: history.length,
                average_risk_score: avgScore,
                history: history.map(h => ({
                    claim_id: h.claim_id,
                    risk_level: h.risk_level,
                    fraud_score: h.fraud_score,
                    analyzed_at: h.analyzed_at
                }))
            });
        } catch (error) {
            console.error('[gRPC] Error in GetCustomerFraudHistory:', error);
            callback({
                code: grpc.status.INTERNAL,
                message: error.message
            });
        }
    },
    
    StreamFraudAlerts: (call) => {
        const subscription = call.request;
        const subscriberId = subscription.subscriber_id || `SUB-${Date.now()}`;
        
        console.log(`[gRPC] New alert subscription: ${subscriberId}`);
        
        alertSubscribers.set(subscriberId, (alert) => {
            if (subscription.risk_levels && subscription.risk_levels.length > 0) {
                if (!subscription.risk_levels.includes(alert.risk_level)) {
                    return;
                }
            }
            
            if (subscription.min_fraud_score > 0 && alert.fraud_score < subscription.min_fraud_score) {
                return;
            }
            
            call.write(alert);
        });
        
        call.write({
            alert_id: 'CONNECTED',
            claim_id: '',
            customer_id: '',
            risk_level: 'INFO',
            fraud_score: 0,
            message: `Connected to fraud alert stream. Subscriber: ${subscriberId}`,
            timestamp: new Date().toISOString()
        });
        
        call.on('cancelled', () => {
            console.log(`[gRPC] Subscriber disconnected: ${subscriberId}`);
            alertSubscribers.delete(subscriberId);
        });
        
        call.on('error', (error) => {
            console.log(`[gRPC] Subscriber error: ${subscriberId}`, error.message);
            alertSubscribers.delete(subscriberId);
        });
    }
};

function startServer() {
    const server = new grpc.Server();
    
    server.addService(fraudProto.FraudDetectionService.service, serviceImplementation);
    
    server.bindAsync(
        `0.0.0.0:${PORT}`,
        grpc.ServerCredentials.createInsecure(),
        (error, port) => {
            if (error) {
                console.error('[gRPC] Failed to start server:', error);
                return;
            }
            console.log(`[gRPC] Fraud Detection Service running on port ${port}`);
            console.log(`[gRPC] Proto file: ${PROTO_PATH}`);
        }
    );
    
    return server;
}

const server = startServer();

module.exports = { server, serviceImplementation };
