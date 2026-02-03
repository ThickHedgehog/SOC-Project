const { v4: uuidv4 } = require('uuid');

const ClaimStatus = {
    SUBMITTED: 'SUBMITTED',
    IDENTITY_VERIFIED: 'IDENTITY_VERIFIED',
    IDENTITY_FAILED: 'IDENTITY_FAILED',
    POLICY_VALIDATED: 'POLICY_VALIDATED',
    POLICY_INVALID: 'POLICY_INVALID',
    FRAUD_CHECKED: 'FRAUD_CHECKED',
    FRAUD_REJECTED: 'FRAUD_REJECTED',
    ELIGIBILITY_PASSED: 'ELIGIBILITY_PASSED',
    ELIGIBILITY_FAILED: 'ELIGIBILITY_FAILED',
    DOCUMENTS_REQUESTED: 'DOCUMENTS_REQUESTED',
    DOCUMENTS_APPROVED: 'DOCUMENTS_APPROVED',
    DOCUMENTS_REJECTED: 'DOCUMENTS_REJECTED',
    EXPERT_REVIEW: 'EXPERT_REVIEW',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED',
    PAYMENT_AUTHORIZED: 'PAYMENT_AUTHORIZED',
    PAYMENT_FAILED: 'PAYMENT_FAILED',
    COMPLETED: 'COMPLETED'
};

const ClaimType = {
    HEALTH: 'HEALTH',
    AUTO: 'AUTO',
    HOME: 'HOME',
    LIFE: 'LIFE',
    TRAVEL: 'TRAVEL'
};

const FraudRiskLevel = {
    LOW: 'LOW',
    MEDIUM: 'MEDIUM',
    HIGH: 'HIGH'
};

class Claim {
    constructor(data) {
        this.id = data.id || uuidv4();
        this.customerId = data.customerId;
        this.customerName = data.customerName;
        this.customerEmail = data.customerEmail;
        this.customerPhone = data.customerPhone;
        this.policyNumber = data.policyNumber;
        this.claimType = data.claimType;
        this.claimedAmount = data.claimedAmount;
        this.description = data.description;
        this.status = data.status || ClaimStatus.SUBMITTED;
        this.fraudRiskLevel = data.fraudRiskLevel || null;
        this.approvedAmount = data.approvedAmount || null;
        this.documents = data.documents || [];
        this.expertDecision = data.expertDecision || null;
        this.expertComments = data.expertComments || null;
        this.history = data.history || [];
        this.createdAt = data.createdAt || new Date().toISOString();
        this.updatedAt = data.updatedAt || new Date().toISOString();
    }

    addHistoryEntry(status, message, service) {
        this.history.push({
            timestamp: new Date().toISOString(),
            status,
            message,
            service
        });
        this.status = status;
        this.updatedAt = new Date().toISOString();
    }

    toJSON() {
        return {
            id: this.id,
            customerId: this.customerId,
            customerName: this.customerName,
            customerEmail: this.customerEmail,
            customerPhone: this.customerPhone,
            policyNumber: this.policyNumber,
            claimType: this.claimType,
            claimedAmount: this.claimedAmount,
            description: this.description,
            status: this.status,
            fraudRiskLevel: this.fraudRiskLevel,
            approvedAmount: this.approvedAmount,
            documents: this.documents,
            expertDecision: this.expertDecision,
            expertComments: this.expertComments,
            history: this.history,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt
        };
    }
}

const claimsDatabase = new Map();

const ClaimDatabase = {
    save(claim) {
        claimsDatabase.set(claim.id, claim);
        return claim;
    },
    
    findById(id) {
        return claimsDatabase.get(id) || null;
    },
    
    findAll() {
        return Array.from(claimsDatabase.values());
    },
    
    findByCustomerId(customerId) {
        return Array.from(claimsDatabase.values())
            .filter(claim => claim.customerId === customerId);
    },
    
    findByStatus(status) {
        return Array.from(claimsDatabase.values())
            .filter(claim => claim.status === status);
    },
    
    update(id, updates) {
        const claim = claimsDatabase.get(id);
        if (claim) {
            Object.assign(claim, updates, { updatedAt: new Date().toISOString() });
            claimsDatabase.set(id, claim);
            return claim;
        }
        return null;
    },
    
    delete(id) {
        return claimsDatabase.delete(id);
    },
    
    clear() {
        claimsDatabase.clear();
    }
};

module.exports = {
    Claim,
    ClaimStatus,
    ClaimType,
    FraudRiskLevel,
    ClaimDatabase
};
