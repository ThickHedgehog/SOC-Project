const { v4: uuidv4 } = require('uuid');

class Customer {
    constructor(data) {
        this.id = data.id || uuidv4();
        this.customerId = data.customerId;
        this.name = data.name;
        this.email = data.email;
        this.phone = data.phone;
        this.address = data.address;
        this.dateOfBirth = data.dateOfBirth;
        this.identityNumber = data.identityNumber;
        this.verified = data.verified || false;
        this.createdAt = data.createdAt || new Date().toISOString();
    }

    toJSON() {
        return {
            id: this.id,
            customerId: this.customerId,
            name: this.name,
            email: this.email,
            phone: this.phone,
            address: this.address,
            dateOfBirth: this.dateOfBirth,
            identityNumber: this.identityNumber,
            verified: this.verified,
            createdAt: this.createdAt
        };
    }
}

const customersDatabase = new Map();

function initializeSampleCustomers() {
    const sampleCustomers = [
        new Customer({
            customerId: 'CUST-001',
            name: 'John Doe',
            email: 'john.doe@email.com',
            phone: '+1-555-0101',
            address: '123 Main St, New York, NY 10001',
            dateOfBirth: '1985-03-15',
            identityNumber: 'ID-123456789',
            verified: true
        }),
        new Customer({
            customerId: 'CUST-002',
            name: 'Jane Smith',
            email: 'jane.smith@email.com',
            phone: '+1-555-0102',
            address: '456 Oak Ave, Los Angeles, CA 90001',
            dateOfBirth: '1990-07-22',
            identityNumber: 'ID-987654321',
            verified: true
        }),
        new Customer({
            customerId: 'CUST-003',
            name: 'Bob Johnson',
            email: 'bob.johnson@email.com',
            phone: '+1-555-0103',
            address: '789 Pine Rd, Chicago, IL 60601',
            dateOfBirth: '1978-11-08',
            identityNumber: 'ID-456789123',
            verified: true
        }),
        new Customer({
            customerId: 'CUST-004',
            name: 'Alice Brown',
            email: 'alice.brown@email.com',
            phone: '+1-555-0104',
            address: '321 Elm St, Houston, TX 77001',
            dateOfBirth: '1995-01-30',
            identityNumber: 'ID-789123456',
            verified: false
        }),
        new Customer({
            customerId: 'CUST-005',
            name: 'Charlie Wilson',
            email: 'charlie.wilson@email.com',
            phone: '+1-555-0105',
            address: '654 Maple Dr, Phoenix, AZ 85001',
            dateOfBirth: '1982-09-12',
            identityNumber: 'ID-321654987',
            verified: true
        })
    ];

    sampleCustomers.forEach(customer => {
        customersDatabase.set(customer.customerId, customer);
    });
}

const CustomerDatabase = {
    save(customer) {
        customersDatabase.set(customer.customerId, customer);
        return customer;
    },
    
    findByCustomerId(customerId) {
        return customersDatabase.get(customerId) || null;
    },
    
    findByIdentityNumber(identityNumber) {
        return Array.from(customersDatabase.values())
            .find(customer => customer.identityNumber === identityNumber) || null;
    },
    
    findAll() {
        return Array.from(customersDatabase.values());
    },
    
    findByEmail(email) {
        return Array.from(customersDatabase.values())
            .find(customer => customer.email === email) || null;
    },
    
    update(customerId, updates) {
        const customer = customersDatabase.get(customerId);
        if (customer) {
            Object.assign(customer, updates);
            customersDatabase.set(customerId, customer);
            return customer;
        }
        return null;
    },
    
    delete(customerId) {
        return customersDatabase.delete(customerId);
    },
    
    initialize() {
        if (customersDatabase.size === 0) {
            initializeSampleCustomers();
        }
    }
};

module.exports = {
    Customer,
    CustomerDatabase
};
