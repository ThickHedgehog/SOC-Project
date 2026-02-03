const axios = require('axios');

const GRAPHQL_URL = process.env.GRAPHQL_URL || 'http://localhost:4000/graphql';

class ClaimTrackingClient {
    constructor(url = GRAPHQL_URL) {
        this.url = url;
    }

    async query(query, variables = {}) {
        const response = await axios.post(this.url, { query, variables });
        
        if (response.data.errors) {
            throw new Error(response.data.errors[0].message);
        }
        
        return response.data.data;
    }

    async getClaims(filter = {}, pagination = { page: 1, pageSize: 10 }) {
        return this.query(`
            query GetClaims($filter: ClaimFilterInput, $pagination: PaginationInput) {
                claims(filter: $filter, pagination: $pagination) {
                    claims {
                        id
                        customerId
                        customerName
                        policyNumber
                        claimType
                        claimedAmount
                        status
                        fraudRiskLevel
                        approvedAmount
                        createdAt
                    }
                    totalCount
                    page
                    pageSize
                    hasNextPage
                }
            }
        `, { filter, pagination });
    }

    async getClaim(id) {
        return this.query(`
            query GetClaim($id: ID!) {
                claim(id: $id) {
                    id
                    customerId
                    customerName
                    customerEmail
                    policyNumber
                    claimType
                    claimedAmount
                    description
                    status
                    fraudRiskLevel
                    approvedAmount
                    expertDecision
                    expertComments
                    history {
                        timestamp
                        status
                        message
                        service
                    }
                    policy {
                        policyNumber
                        type
                        coverageAmount
                        deductible
                        isActive
                    }
                    createdAt
                    updatedAt
                }
            }
        `, { id });
    }

    async trackClaim(id) {
        return this.query(`
            query TrackClaim($id: ID!) {
                trackClaim(id: $id) {
                    id
                    status
                    history {
                        timestamp
                        status
                        message
                        service
                    }
                }
            }
        `, { id });
    }

    async getStatistics() {
        return this.query(`
            query {
                statistics {
                    totalClaims
                    pendingClaims
                    approvedClaims
                    rejectedClaims
                    completedClaims
                    totalClaimedAmount
                    totalApprovedAmount
                    averageProcessingTime
                    claimsByType {
                        type
                        count
                    }
                    claimsByStatus {
                        status
                        count
                    }
                }
            }
        `);
    }

    async getCustomerClaims(customerId) {
        return this.query(`
            query GetCustomerClaims($customerId: String!) {
                customerClaims(customerId: $customerId) {
                    id
                    claimType
                    claimedAmount
                    status
                    createdAt
                }
            }
        `, { customerId });
    }

    async getCustomer(customerId) {
        return this.query(`
            query GetCustomer($customerId: String!) {
                customer(customerId: $customerId) {
                    customerId
                    name
                    email
                    phone
                    verified
                    claims {
                        id
                        status
                        claimedAmount
                    }
                    policies {
                        policyNumber
                        type
                        isActive
                    }
                }
            }
        `, { customerId });
    }

    async submitClaim(input) {
        return this.query(`
            mutation SubmitClaim($input: SubmitClaimInput!) {
                submitClaim(input: $input) {
                    id
                    status
                    customerName
                    claimType
                    claimedAmount
                    createdAt
                }
            }
        `, { input });
    }

    async addDocument(claimId, documentType, documentName) {
        return this.query(`
            mutation AddDocument($input: AddDocumentInput!) {
                addDocument(input: $input) {
                    id
                    documents {
                        type
                        name
                    }
                }
            }
        `, { input: { claimId, documentType, documentName } });
    }

    async searchClaims(searchQuery, pagination = { page: 1, pageSize: 10 }) {
        return this.query(`
            query SearchClaims($query: String!, $pagination: PaginationInput) {
                searchClaims(query: $query, pagination: $pagination) {
                    claims {
                        id
                        customerName
                        description
                        status
                    }
                    totalCount
                }
            }
        `, { query: searchQuery, pagination });
    }

    async getPolicies() {
        return this.query(`
            query {
                policies {
                    policyNumber
                    customerName
                    type
                    status
                    coverageAmount
                    deductible
                    isActive
                    startDate
                    endDate
                }
            }
        `);
    }
}

async function demo() {
    console.log('=== GraphQL Claim Tracking Client Demo ===\n');

    const client = new ClaimTrackingClient();

    try {
        console.log('1. Getting statistics...');
        const stats = await client.getStatistics();
        console.log('Statistics:', JSON.stringify(stats.statistics, null, 2));

        console.log('\n2. Getting policies...');
        const policies = await client.getPolicies();
        console.log('Policies:', JSON.stringify(policies.policies.slice(0, 3), null, 2));

        console.log('\n3. Getting customer details...');
        const customer = await client.getCustomer('CUST-001');
        console.log('Customer:', JSON.stringify(customer.customer, null, 2));

        console.log('\n4. Submitting new claim...');
        const newClaim = await client.submitClaim({
            customerId: 'CUST-001',
            customerName: 'John Doe',
            customerEmail: 'john.doe@email.com',
            policyNumber: 'POL-001',
            claimType: 'HEALTH',
            claimedAmount: 3500,
            description: 'Medical expenses for dental surgery'
        });
        console.log('New Claim:', JSON.stringify(newClaim.submitClaim, null, 2));

        if (newClaim.submitClaim?.id) {
            console.log('\n5. Tracking claim...');
            const tracked = await client.trackClaim(newClaim.submitClaim.id);
            console.log('Tracked Claim:', JSON.stringify(tracked.trackClaim, null, 2));
        }

        console.log('\n6. Getting all claims...');
        const claims = await client.getClaims({}, { page: 1, pageSize: 5 });
        console.log('Claims:', JSON.stringify(claims.claims, null, 2));

    } catch (error) {
        console.error('Error:', error.message);
    }
}

module.exports = ClaimTrackingClient;

if (require.main === module) {
    demo().catch(console.error);
}
