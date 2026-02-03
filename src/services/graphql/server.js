const { ApolloServer } = require('@apollo/server');
const { startStandaloneServer } = require('@apollo/server/standalone');
const { ClaimDatabase, ClaimStatus, ClaimType } = require('../../models/claim');
const { PolicyDatabase } = require('../../models/policy');
const { CustomerDatabase } = require('../../models/customer');

const PORT = process.env.GRAPHQL_PORT || 4000;

PolicyDatabase.initialize();
CustomerDatabase.initialize();

const typeDefs = `#graphql
    """
    Claim status enumeration
    """
    enum ClaimStatus {
        SUBMITTED
        IDENTITY_VERIFIED
        IDENTITY_FAILED
        POLICY_VALIDATED
        POLICY_INVALID
        FRAUD_CHECKED
        FRAUD_REJECTED
        ELIGIBILITY_PASSED
        ELIGIBILITY_FAILED
        DOCUMENTS_REQUESTED
        DOCUMENTS_APPROVED
        DOCUMENTS_REJECTED
        EXPERT_REVIEW
        APPROVED
        REJECTED
        PAYMENT_AUTHORIZED
        PAYMENT_FAILED
        COMPLETED
    }

    """
    Claim type enumeration
    """
    enum ClaimType {
        HEALTH
        AUTO
        HOME
        LIFE
        TRAVEL
    }

    """
    Fraud risk level enumeration
    """
    enum FraudRiskLevel {
        LOW
        MEDIUM
        HIGH
    }

    """
    Policy status enumeration
    """
    enum PolicyStatus {
        ACTIVE
        EXPIRED
        CANCELLED
        SUSPENDED
    }

    """
    History entry for claim processing steps
    """
    type HistoryEntry {
        timestamp: String!
        status: ClaimStatus!
        message: String!
        service: String!
    }

    """
    Document attached to a claim
    """
    type Document {
        type: String!
        name: String!
    }

    """
    Insurance claim
    """
    type Claim {
        id: ID!
        customerId: String!
        customerName: String!
        customerEmail: String!
        customerPhone: String
        policyNumber: String!
        claimType: ClaimType!
        claimedAmount: Float!
        description: String!
        status: ClaimStatus!
        fraudRiskLevel: FraudRiskLevel
        approvedAmount: Float
        documents: [Document!]
        expertDecision: String
        expertComments: String
        history: [HistoryEntry!]!
        createdAt: String!
        updatedAt: String!
        policy: Policy
        customer: Customer
    }

    """
    Insurance policy
    """
    type Policy {
        id: ID!
        policyNumber: String!
        customerId: String!
        customerName: String!
        type: String!
        status: PolicyStatus!
        coverageAmount: Float!
        deductible: Float!
        coveredClaims: [String!]!
        startDate: String!
        endDate: String!
        premium: Float!
        createdAt: String!
        isActive: Boolean!
    }

    """
    Customer information
    """
    type Customer {
        id: ID!
        customerId: String!
        name: String!
        email: String!
        phone: String!
        address: String
        dateOfBirth: String
        verified: Boolean!
        createdAt: String!
        claims: [Claim!]
        policies: [Policy!]
    }

    """
    Claim statistics
    """
    type ClaimStatistics {
        totalClaims: Int!
        pendingClaims: Int!
        approvedClaims: Int!
        rejectedClaims: Int!
        completedClaims: Int!
        totalClaimedAmount: Float!
        totalApprovedAmount: Float!
        averageProcessingTime: String
        claimsByType: [ClaimTypeCount!]!
        claimsByStatus: [ClaimStatusCount!]!
    }

    type ClaimTypeCount {
        type: ClaimType!
        count: Int!
    }

    type ClaimStatusCount {
        status: ClaimStatus!
        count: Int!
    }

    """
    Search result with pagination
    """
    type ClaimSearchResult {
        claims: [Claim!]!
        totalCount: Int!
        page: Int!
        pageSize: Int!
        hasNextPage: Boolean!
    }

    """
    Query inputs
    """
    input ClaimFilterInput {
        customerId: String
        status: ClaimStatus
        claimType: ClaimType
        minAmount: Float
        maxAmount: Float
        fromDate: String
        toDate: String
    }

    input PaginationInput {
        page: Int = 1
        pageSize: Int = 10
    }

    """
    Root Query type
    """
    type Query {
        """
        Get a specific claim by ID
        """
        claim(id: ID!): Claim

        """
        Get all claims with optional filtering
        """
        claims(filter: ClaimFilterInput, pagination: PaginationInput): ClaimSearchResult!

        """
        Get claims for a specific customer
        """
        customerClaims(customerId: String!): [Claim!]!

        """
        Track claim status and history
        """
        trackClaim(id: ID!): Claim

        """
        Get a policy by policy number
        """
        policy(policyNumber: String!): Policy

        """
        Get all policies
        """
        policies: [Policy!]!

        """
        Get a customer by ID
        """
        customer(customerId: String!): Customer

        """
        Get all customers
        """
        customers: [Customer!]!

        """
        Get claim statistics
        """
        statistics: ClaimStatistics!

        """
        Search claims by description
        """
        searchClaims(query: String!, pagination: PaginationInput): ClaimSearchResult!
    }

    """
    Mutation inputs
    """
    input SubmitClaimInput {
        customerId: String!
        customerName: String!
        customerEmail: String!
        customerPhone: String
        policyNumber: String!
        claimType: ClaimType!
        claimedAmount: Float!
        description: String!
    }

    input AddDocumentInput {
        claimId: ID!
        documentType: String!
        documentName: String!
    }

    """
    Root Mutation type
    """
    type Mutation {
        """
        Submit a new claim
        """
        submitClaim(input: SubmitClaimInput!): Claim!

        """
        Add document to a claim
        """
        addDocument(input: AddDocumentInput!): Claim!

        """
        Cancel a claim (only if not yet processed)
        """
        cancelClaim(id: ID!): Claim
    }

    """
    Subscription type for real-time updates
    """
    type Subscription {
        """
        Subscribe to claim status updates
        """
        claimStatusUpdated(claimId: ID!): Claim!
    }
`;

const resolvers = {
    Query: {
        claim: (_, { id }) => {
            const claim = ClaimDatabase.findById(id);
            return claim ? claim.toJSON() : null;
        },

        claims: (_, { filter = {}, pagination = {} }) => {
            let claims = ClaimDatabase.findAll().map(c => c.toJSON ? c.toJSON() : c);

            if (filter.customerId) {
                claims = claims.filter(c => c.customerId === filter.customerId);
            }
            if (filter.status) {
                claims = claims.filter(c => c.status === filter.status);
            }
            if (filter.claimType) {
                claims = claims.filter(c => c.claimType === filter.claimType);
            }
            if (filter.minAmount) {
                claims = claims.filter(c => c.claimedAmount >= filter.minAmount);
            }
            if (filter.maxAmount) {
                claims = claims.filter(c => c.claimedAmount <= filter.maxAmount);
            }
            if (filter.fromDate) {
                claims = claims.filter(c => new Date(c.createdAt) >= new Date(filter.fromDate));
            }
            if (filter.toDate) {
                claims = claims.filter(c => new Date(c.createdAt) <= new Date(filter.toDate));
            }

            const page = pagination.page || 1;
            const pageSize = pagination.pageSize || 10;
            const totalCount = claims.length;
            const start = (page - 1) * pageSize;
            const paginatedClaims = claims.slice(start, start + pageSize);

            return {
                claims: paginatedClaims,
                totalCount,
                page,
                pageSize,
                hasNextPage: start + pageSize < totalCount
            };
        },

        customerClaims: (_, { customerId }) => {
            return ClaimDatabase.findByCustomerId(customerId).map(c => c.toJSON ? c.toJSON() : c);
        },

        trackClaim: (_, { id }) => {
            const claim = ClaimDatabase.findById(id);
            return claim ? claim.toJSON() : null;
        },

        policy: (_, { policyNumber }) => {
            const policy = PolicyDatabase.findByPolicyNumber(policyNumber);
            if (!policy) return null;
            return {
                ...policy.toJSON(),
                isActive: policy.isActive()
            };
        },

        policies: () => {
            return PolicyDatabase.findAll().map(p => ({
                ...p.toJSON(),
                isActive: p.isActive()
            }));
        },

        customer: (_, { customerId }) => {
            const customer = CustomerDatabase.findByCustomerId(customerId);
            return customer ? customer.toJSON() : null;
        },

        customers: () => {
            return CustomerDatabase.findAll().map(c => c.toJSON());
        },

        statistics: () => {
            const claims = ClaimDatabase.findAll().map(c => c.toJSON ? c.toJSON() : c);
            
            const pendingStatuses = [
                ClaimStatus.SUBMITTED,
                ClaimStatus.IDENTITY_VERIFIED,
                ClaimStatus.POLICY_VALIDATED,
                ClaimStatus.FRAUD_CHECKED,
                ClaimStatus.DOCUMENTS_APPROVED,
                ClaimStatus.EXPERT_REVIEW
            ];
            
            const rejectedStatuses = [
                ClaimStatus.IDENTITY_FAILED,
                ClaimStatus.POLICY_INVALID,
                ClaimStatus.FRAUD_REJECTED,
                ClaimStatus.ELIGIBILITY_FAILED,
                ClaimStatus.DOCUMENTS_REJECTED,
                ClaimStatus.REJECTED,
                ClaimStatus.PAYMENT_FAILED
            ];

            const claimsByType = Object.values(ClaimType).map(type => ({
                type,
                count: claims.filter(c => c.claimType === type).length
            }));

            const statusCounts = {};
            claims.forEach(c => {
                statusCounts[c.status] = (statusCounts[c.status] || 0) + 1;
            });
            const claimsByStatus = Object.entries(statusCounts).map(([status, count]) => ({
                status,
                count
            }));

            return {
                totalClaims: claims.length,
                pendingClaims: claims.filter(c => pendingStatuses.includes(c.status)).length,
                approvedClaims: claims.filter(c => c.status === ClaimStatus.APPROVED || c.status === ClaimStatus.PAYMENT_AUTHORIZED).length,
                rejectedClaims: claims.filter(c => rejectedStatuses.includes(c.status)).length,
                completedClaims: claims.filter(c => c.status === ClaimStatus.COMPLETED).length,
                totalClaimedAmount: claims.reduce((sum, c) => sum + c.claimedAmount, 0),
                totalApprovedAmount: claims.reduce((sum, c) => sum + (c.approvedAmount || 0), 0),
                averageProcessingTime: '3-5 business days',
                claimsByType,
                claimsByStatus
            };
        },

        searchClaims: (_, { query, pagination = {} }) => {
            let claims = ClaimDatabase.findAll().map(c => c.toJSON ? c.toJSON() : c);
            
            const searchLower = query.toLowerCase();
            claims = claims.filter(c => 
                c.description.toLowerCase().includes(searchLower) ||
                c.customerName.toLowerCase().includes(searchLower) ||
                c.id.toLowerCase().includes(searchLower)
            );

            const page = pagination.page || 1;
            const pageSize = pagination.pageSize || 10;
            const totalCount = claims.length;
            const start = (page - 1) * pageSize;
            const paginatedClaims = claims.slice(start, start + pageSize);

            return {
                claims: paginatedClaims,
                totalCount,
                page,
                pageSize,
                hasNextPage: start + pageSize < totalCount
            };
        }
    },

    Mutation: {
        submitClaim: (_, { input }) => {
            const { Claim } = require('../../models/claim');
            
            const claim = new Claim({
                customerId: input.customerId,
                customerName: input.customerName,
                customerEmail: input.customerEmail,
                customerPhone: input.customerPhone,
                policyNumber: input.policyNumber,
                claimType: input.claimType,
                claimedAmount: input.claimedAmount,
                description: input.description
            });

            claim.addHistoryEntry(ClaimStatus.SUBMITTED, 'Claim submitted via GraphQL', 'GraphQLService');
            ClaimDatabase.save(claim);

            console.log(`[GraphQL] New claim submitted: ${claim.id}`);
            return claim.toJSON();
        },

        addDocument: (_, { input }) => {
            const claim = ClaimDatabase.findById(input.claimId);
            if (!claim) {
                throw new Error('Claim not found');
            }

            claim.documents.push({
                type: input.documentType,
                name: input.documentName
            });
            claim.updatedAt = new Date().toISOString();
            ClaimDatabase.save(claim);

            console.log(`[GraphQL] Document added to claim ${input.claimId}`);
            return claim.toJSON();
        },

        cancelClaim: (_, { id }) => {
            const claim = ClaimDatabase.findById(id);
            if (!claim) {
                throw new Error('Claim not found');
            }

            const cancellableStatuses = [
                ClaimStatus.SUBMITTED,
                ClaimStatus.IDENTITY_VERIFIED,
                ClaimStatus.POLICY_VALIDATED
            ];

            if (!cancellableStatuses.includes(claim.status)) {
                throw new Error('Claim cannot be cancelled at this stage');
            }

            claim.addHistoryEntry(ClaimStatus.REJECTED, 'Claim cancelled by customer', 'GraphQLService');
            ClaimDatabase.save(claim);

            console.log(`[GraphQL] Claim cancelled: ${id}`);
            return claim.toJSON();
        }
    },

    Claim: {
        policy: (claim) => {
            const policy = PolicyDatabase.findByPolicyNumber(claim.policyNumber);
            if (!policy) return null;
            return {
                ...policy.toJSON(),
                isActive: policy.isActive()
            };
        },
        customer: (claim) => {
            const customer = CustomerDatabase.findByCustomerId(claim.customerId);
            return customer ? customer.toJSON() : null;
        }
    },

    Customer: {
        claims: (customer) => {
            return ClaimDatabase.findByCustomerId(customer.customerId).map(c => c.toJSON ? c.toJSON() : c);
        },
        policies: (customer) => {
            return PolicyDatabase.findByCustomerId(customer.customerId).map(p => ({
                ...p.toJSON(),
                isActive: p.isActive()
            }));
        }
    }
};

async function startServer() {
    const server = new ApolloServer({
        typeDefs,
        resolvers,
        introspection: true,
    });

    const { url } = await startStandaloneServer(server, {
        listen: { port: PORT }
    });

    console.log(`[GraphQL] Claim Tracking Service running at ${url}`);
    console.log(`[GraphQL] GraphQL Playground available at ${url}`);
    
    return server;
}

startServer().catch(console.error);

module.exports = { typeDefs, resolvers };
