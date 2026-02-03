const { v4: uuidv4 } = require('uuid');

const PolicyStatus = {
    ACTIVE: 'ACTIVE',
    EXPIRED: 'EXPIRED',
    CANCELLED: 'CANCELLED',
    SUSPENDED: 'SUSPENDED'
};

class Policy {
    constructor(data) {
        this.id = data.id || uuidv4();
        this.policyNumber = data.policyNumber;
        this.customerId = data.customerId;
        this.customerName = data.customerName;
        this.type = data.type;
        this.status = data.status || PolicyStatus.ACTIVE;
        this.coverageAmount = data.coverageAmount;
        this.deductible = data.deductible || 0;
        this.coveredClaims = data.coveredClaims || [];
        this.startDate = data.startDate;
        this.endDate = data.endDate;
        this.premium = data.premium;
        this.createdAt = data.createdAt || new Date().toISOString();
    }

    isActive() {
        const now = new Date();
        const end = new Date(this.endDate);
        return this.status === PolicyStatus.ACTIVE && now <= end;
    }

    coversClaimType(claimType) {
        return this.coveredClaims.includes(claimType);
    }

    toJSON() {
        return {
            id: this.id,
            policyNumber: this.policyNumber,
            customerId: this.customerId,
            customerName: this.customerName,
            type: this.type,
            status: this.status,
            coverageAmount: this.coverageAmount,
            deductible: this.deductible,
            coveredClaims: this.coveredClaims,
            startDate: this.startDate,
            endDate: this.endDate,
            premium: this.premium,
            createdAt: this.createdAt
        };
    }
}

const policiesDatabase = new Map();

function initializeSamplePolicies() {
    const samplePolicies = [
        new Policy({
            policyNumber: 'POL-001',
            customerId: 'CUST-001',
            customerName: 'John Doe',
            type: 'HEALTH',
            status: PolicyStatus.ACTIVE,
            coverageAmount: 50000,
            deductible: 500,
            coveredClaims: ['HEALTH', 'LIFE'],
            startDate: '2025-01-01',
            endDate: '2026-12-31',
            premium: 250
        }),
        new Policy({
            policyNumber: 'POL-002',
            customerId: 'CUST-002',
            customerName: 'Jane Smith',
            type: 'AUTO',
            status: PolicyStatus.ACTIVE,
            coverageAmount: 30000,
            deductible: 1000,
            coveredClaims: ['AUTO'],
            startDate: '2025-01-01',
            endDate: '2026-06-30',
            premium: 150
        }),
        new Policy({
            policyNumber: 'POL-003',
            customerId: 'CUST-003',
            customerName: 'Bob Johnson',
            type: 'HOME',
            status: PolicyStatus.ACTIVE,
            coverageAmount: 100000,
            deductible: 2000,
            coveredClaims: ['HOME', 'TRAVEL'],
            startDate: '2025-01-01',
            endDate: '2027-01-01',
            premium: 400
        }),
        new Policy({
            policyNumber: 'POL-004',
            customerId: 'CUST-004',
            customerName: 'Alice Brown',
            type: 'LIFE',
            status: PolicyStatus.EXPIRED,
            coverageAmount: 200000,
            deductible: 0,
            coveredClaims: ['LIFE'],
            startDate: '2023-01-01',
            endDate: '2024-12-31',
            premium: 100
        }),
        new Policy({
            policyNumber: 'POL-005',
            customerId: 'CUST-005',
            customerName: 'Charlie Wilson',
            type: 'TRAVEL',
            status: PolicyStatus.ACTIVE,
            coverageAmount: 25000,
            deductible: 200,
            coveredClaims: ['TRAVEL', 'HEALTH'],
            startDate: '2025-06-01',
            endDate: '2026-05-31',
            premium: 75
        })
    ];

    samplePolicies.forEach(policy => {
        policiesDatabase.set(policy.policyNumber, policy);
    });
}

const PolicyDatabase = {
    save(policy) {
        policiesDatabase.set(policy.policyNumber, policy);
        return policy;
    },
    
    findByPolicyNumber(policyNumber) {
        return policiesDatabase.get(policyNumber) || null;
    },
    
    findById(id) {
        return Array.from(policiesDatabase.values())
            .find(policy => policy.id === id) || null;
    },
    
    findAll() {
        return Array.from(policiesDatabase.values());
    },
    
    findByCustomerId(customerId) {
        return Array.from(policiesDatabase.values())
            .filter(policy => policy.customerId === customerId);
    },
    
    update(policyNumber, updates) {
        const policy = policiesDatabase.get(policyNumber);
        if (policy) {
            Object.assign(policy, updates);
            policiesDatabase.set(policyNumber, policy);
            return policy;
        }
        return null;
    },
    
    delete(policyNumber) {
        return policiesDatabase.delete(policyNumber);
    },
    
    initialize() {
        if (policiesDatabase.size === 0) {
            initializeSamplePolicies();
        }
    }
};

module.exports = {
    Policy,
    PolicyStatus,
    PolicyDatabase
};
