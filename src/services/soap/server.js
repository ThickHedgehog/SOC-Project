const soap = require('soap');
const http = require('http');
const { CustomerDatabase } = require('../../models/customer');
const { ClaimDatabase, ClaimStatus } = require('../../models/claim');

const PORT = process.env.SOAP_PORT || 3002;

CustomerDatabase.initialize();

const wsdl = `<?xml version="1.0" encoding="UTF-8"?>
<definitions name="IdentityVerificationService"
             targetNamespace="http://insurance.example.com/identity"
             xmlns="http://schemas.xmlsoap.org/wsdl/"
             xmlns:soap="http://schemas.xmlsoap.org/wsdl/soap/"
             xmlns:tns="http://insurance.example.com/identity"
             xmlns:xsd="http://www.w3.org/2001/XMLSchema">

    <types>
        <xsd:schema targetNamespace="http://insurance.example.com/identity">
            <xsd:element name="VerifyIdentityRequest">
                <xsd:complexType>
                    <xsd:sequence>
                        <xsd:element name="customerId" type="xsd:string"/>
                        <xsd:element name="customerName" type="xsd:string"/>
                        <xsd:element name="identityNumber" type="xsd:string" minOccurs="0"/>
                        <xsd:element name="dateOfBirth" type="xsd:string" minOccurs="0"/>
                        <xsd:element name="claimId" type="xsd:string" minOccurs="0"/>
                    </xsd:sequence>
                </xsd:complexType>
            </xsd:element>
            <xsd:element name="VerifyIdentityResponse">
                <xsd:complexType>
                    <xsd:sequence>
                        <xsd:element name="verified" type="xsd:boolean"/>
                        <xsd:element name="verificationId" type="xsd:string"/>
                        <xsd:element name="customerId" type="xsd:string"/>
                        <xsd:element name="message" type="xsd:string"/>
                        <xsd:element name="verificationDate" type="xsd:string"/>
                        <xsd:element name="riskScore" type="xsd:int"/>
                    </xsd:sequence>
                </xsd:complexType>
            </xsd:element>
            <xsd:element name="GetCustomerDetailsRequest">
                <xsd:complexType>
                    <xsd:sequence>
                        <xsd:element name="customerId" type="xsd:string"/>
                    </xsd:sequence>
                </xsd:complexType>
            </xsd:element>
            <xsd:element name="GetCustomerDetailsResponse">
                <xsd:complexType>
                    <xsd:sequence>
                        <xsd:element name="found" type="xsd:boolean"/>
                        <xsd:element name="customerId" type="xsd:string"/>
                        <xsd:element name="name" type="xsd:string"/>
                        <xsd:element name="email" type="xsd:string"/>
                        <xsd:element name="phone" type="xsd:string"/>
                        <xsd:element name="verified" type="xsd:boolean"/>
                    </xsd:sequence>
                </xsd:complexType>
            </xsd:element>
            <xsd:element name="CheckVerificationStatusRequest">
                <xsd:complexType>
                    <xsd:sequence>
                        <xsd:element name="verificationId" type="xsd:string"/>
                    </xsd:sequence>
                </xsd:complexType>
            </xsd:element>
            <xsd:element name="CheckVerificationStatusResponse">
                <xsd:complexType>
                    <xsd:sequence>
                        <xsd:element name="verificationId" type="xsd:string"/>
                        <xsd:element name="status" type="xsd:string"/>
                        <xsd:element name="completedAt" type="xsd:string"/>
                    </xsd:sequence>
                </xsd:complexType>
            </xsd:element>
        </xsd:schema>
    </types>

    <message name="VerifyIdentityInput">
        <part name="parameters" element="tns:VerifyIdentityRequest"/>
    </message>
    <message name="VerifyIdentityOutput">
        <part name="parameters" element="tns:VerifyIdentityResponse"/>
    </message>
    <message name="GetCustomerDetailsInput">
        <part name="parameters" element="tns:GetCustomerDetailsRequest"/>
    </message>
    <message name="GetCustomerDetailsOutput">
        <part name="parameters" element="tns:GetCustomerDetailsResponse"/>
    </message>
    <message name="CheckVerificationStatusInput">
        <part name="parameters" element="tns:CheckVerificationStatusRequest"/>
    </message>
    <message name="CheckVerificationStatusOutput">
        <part name="parameters" element="tns:CheckVerificationStatusResponse"/>
    </message>

    <portType name="IdentityVerificationPortType">
        <operation name="VerifyIdentity">
            <input message="tns:VerifyIdentityInput"/>
            <output message="tns:VerifyIdentityOutput"/>
        </operation>
        <operation name="GetCustomerDetails">
            <input message="tns:GetCustomerDetailsInput"/>
            <output message="tns:GetCustomerDetailsOutput"/>
        </operation>
        <operation name="CheckVerificationStatus">
            <input message="tns:CheckVerificationStatusInput"/>
            <output message="tns:CheckVerificationStatusOutput"/>
        </operation>
    </portType>

    <binding name="IdentityVerificationBinding" type="tns:IdentityVerificationPortType">
        <soap:binding style="document" transport="http://schemas.xmlsoap.org/soap/http"/>
        <operation name="VerifyIdentity">
            <soap:operation soapAction="http://insurance.example.com/identity/VerifyIdentity"/>
            <input><soap:body use="literal"/></input>
            <output><soap:body use="literal"/></output>
        </operation>
        <operation name="GetCustomerDetails">
            <soap:operation soapAction="http://insurance.example.com/identity/GetCustomerDetails"/>
            <input><soap:body use="literal"/></input>
            <output><soap:body use="literal"/></output>
        </operation>
        <operation name="CheckVerificationStatus">
            <soap:operation soapAction="http://insurance.example.com/identity/CheckVerificationStatus"/>
            <input><soap:body use="literal"/></input>
            <output><soap:body use="literal"/></output>
        </operation>
    </binding>

    <service name="IdentityVerificationService">
        <port name="IdentityVerificationPort" binding="tns:IdentityVerificationBinding">
            <soap:address location="http://localhost:${PORT}/identity"/>
        </port>
    </service>
</definitions>`;

const verificationRecords = new Map();

const identityService = {
    IdentityVerificationService: {
        IdentityVerificationPort: {
            VerifyIdentity: function(args) {
                console.log('[SOAP] VerifyIdentity called with:', JSON.stringify(args));
                
                const { customerId, customerName, identityNumber, dateOfBirth, claimId } = args;
                
                const customer = CustomerDatabase.findByCustomerId(customerId);
                
                let verified = false;
                let message = '';
                let riskScore = 0;
                
                if (!customer) {
                    verified = Math.random() > 0.2;
                    message = verified 
                        ? 'Identity verified through external system' 
                        : 'Identity verification failed. Please provide additional documentation.';
                    riskScore = verified ? Math.floor(Math.random() * 30) : Math.floor(Math.random() * 50 + 50);
                } else {
                    const nameMatch = customer.name.toLowerCase() === customerName.toLowerCase();
                    const idMatch = !identityNumber || customer.identityNumber === identityNumber;
                    const dobMatch = !dateOfBirth || customer.dateOfBirth === dateOfBirth;
                    
                    verified = nameMatch && idMatch && dobMatch && customer.verified;
                    
                    if (!nameMatch) {
                        message = 'Customer name does not match records';
                        riskScore = 70;
                    } else if (!idMatch) {
                        message = 'Identity number does not match records';
                        riskScore = 80;
                    } else if (!dobMatch) {
                        message = 'Date of birth does not match records';
                        riskScore = 60;
                    } else if (!customer.verified) {
                        message = 'Customer account not yet verified';
                        riskScore = 50;
                    } else {
                        message = 'Identity successfully verified against database records';
                        riskScore = Math.floor(Math.random() * 20);
                    }
                }
                
                const verificationId = `VER-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
                
                verificationRecords.set(verificationId, {
                    verificationId,
                    customerId,
                    verified,
                    completedAt: new Date().toISOString(),
                    status: verified ? 'COMPLETED' : 'FAILED'
                });
                
                if (claimId) {
                    const claim = ClaimDatabase.findById(claimId);
                    if (claim) {
                        const status = verified ? ClaimStatus.IDENTITY_VERIFIED : ClaimStatus.IDENTITY_FAILED;
                        claim.addHistoryEntry(status, message, 'IdentityVerificationService');
                        ClaimDatabase.save(claim);
                    }
                }
                
                console.log(`[SOAP] Identity verification result for ${customerId}: ${verified ? 'VERIFIED' : 'FAILED'}`);
                
                return {
                    verified,
                    verificationId,
                    customerId,
                    message,
                    verificationDate: new Date().toISOString(),
                    riskScore
                };
            },
            
            GetCustomerDetails: function(args) {
                console.log('[SOAP] GetCustomerDetails called with:', JSON.stringify(args));
                
                const { customerId } = args;
                const customer = CustomerDatabase.findByCustomerId(customerId);
                
                if (!customer) {
                    return {
                        found: false,
                        customerId,
                        name: '',
                        email: '',
                        phone: '',
                        verified: false
                    };
                }
                
                return {
                    found: true,
                    customerId: customer.customerId,
                    name: customer.name,
                    email: customer.email,
                    phone: customer.phone,
                    verified: customer.verified
                };
            },
            
            CheckVerificationStatus: function(args) {
                console.log('[SOAP] CheckVerificationStatus called with:', JSON.stringify(args));
                
                const { verificationId } = args;
                const record = verificationRecords.get(verificationId);
                
                if (!record) {
                    return {
                        verificationId,
                        status: 'NOT_FOUND',
                        completedAt: ''
                    };
                }
                
                return {
                    verificationId: record.verificationId,
                    status: record.status,
                    completedAt: record.completedAt
                };
            }
        }
    }
};

const server = http.createServer((req, res) => {
    if (req.url === '/identity?wsdl' && req.method === 'GET') {
        res.setHeader('Content-Type', 'text/xml');
        res.end(wsdl.replace('${PORT}', PORT.toString()));
        return;
    }
    
    if (req.url === '/health' && req.method === 'GET') {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ status: 'healthy', service: 'SOAP Identity Verification', timestamp: new Date().toISOString() }));
        return;
    }
    
    res.writeHead(404);
    res.end('Not Found');
});

server.listen(PORT, () => {
    console.log(`[SOAP] Server starting on port ${PORT}...`);
    
    soap.listen(server, '/identity', identityService, wsdl.replace(/\$\{PORT\}/g, PORT.toString()), () => {
        console.log(`[SOAP] Identity Verification Service running on http://localhost:${PORT}/identity`);
        console.log(`[SOAP] WSDL available at http://localhost:${PORT}/identity?wsdl`);
    });
});

module.exports = { server, identityService };
