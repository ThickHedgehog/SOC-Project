const soap = require('soap');

const WSDL_URL = process.env.SOAP_URL || 'http://localhost:3002/identity?wsdl';

class IdentityVerificationClient {
    constructor() {
        this.client = null;
    }

    /**
     * Initialize SOAP client
     */
    async connect() {
        this.client = await soap.createClientAsync(WSDL_URL);
        return this;
    }

    async verifyIdentity(customerId, customerName, identityNumber = null, dateOfBirth = null, claimId = null) {
        if (!this.client) await this.connect();
        
        const request = {
            customerId,
            customerName,
            identityNumber,
            dateOfBirth,
            claimId
        };

        const [result] = await this.client.VerifyIdentityAsync(request);
        return result;
    }

    async getCustomerDetails(customerId) {
        if (!this.client) await this.connect();
        
        const [result] = await this.client.GetCustomerDetailsAsync({ customerId });
        return result;
    }

    async checkVerificationStatus(verificationId) {
        if (!this.client) await this.connect();
        
        const [result] = await this.client.CheckVerificationStatusAsync({ verificationId });
        return result;
    }

    describe() {
        if (!this.client) return 'Client not connected';
        return this.client.describe();
    }
}

async function demo() {
    console.log('=== SOAP Identity Verification Client Demo ===\n');

    const client = new IdentityVerificationClient();

    try {
        await client.connect();
        console.log('Connected to SOAP service\n');

        console.log('Service Description:');
        console.log(JSON.stringify(client.describe(), null, 2));

        console.log('\n1. Verifying identity...');
        const verifyResult = await client.verifyIdentity(
            'CUST-001',
            'John Doe',
            'ID-123456789',
            '1985-03-15'
        );
        console.log('Verification Result:', JSON.stringify(verifyResult, null, 2));

        console.log('\n2. Getting customer details...');
        const customerResult = await client.getCustomerDetails('CUST-001');
        console.log('Customer Details:', JSON.stringify(customerResult, null, 2));

        if (verifyResult.verificationId) {
            console.log('\n3. Checking verification status...');
            const statusResult = await client.checkVerificationStatus(verifyResult.verificationId);
            console.log('Status:', JSON.stringify(statusResult, null, 2));
        }

        console.log('\n4. Testing with unknown customer...');
        const unknownResult = await client.getCustomerDetails('UNKNOWN-001');
        console.log('Unknown Customer Result:', JSON.stringify(unknownResult, null, 2));

    } catch (error) {
        console.error('Error:', error.message);
    }
}

module.exports = IdentityVerificationClient;

if (require.main === module) {
    demo().catch(console.error);
}
