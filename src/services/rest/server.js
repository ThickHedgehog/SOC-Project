const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const swaggerUi = require('swagger-ui-express');
const swaggerJsdoc = require('swagger-jsdoc');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const { Claim, ClaimStatus, ClaimType, ClaimDatabase } = require('../../models/claim');
const { PolicyDatabase } = require('../../models/policy');
const { CustomerDatabase } = require('../../models/customer');

const app = express();
const PORT = process.env.REST_PORT || 3001;

app.use(cors());
app.use(bodyParser.json());

app.use(express.static(path.join(__dirname, '..', '..', '..', 'public')));

const swaggerOptions = {
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'Insurance Claim Processing REST API',
            version: '1.0.0',
            description: 'REST API for insurance claim submission, policy validation, and claim processing',
            contact: {
                name: 'API Support',
                email: 'support@insurance.com'
            }
        },
        servers: [
            {
                url: `http://localhost:${PORT}`,
                description: 'Development server'
            }
        ],
        tags: [
            { name: 'Claims', description: 'Claim submission and management' },
            { name: 'Policies', description: 'Policy validation' },
            { name: 'Documents', description: 'Document review' },
            { name: 'Expert', description: 'Expert assessment' },
            { name: 'Compensation', description: 'Compensation calculation' },
            { name: 'Payment', description: 'Payment authorization' },
            { name: 'Notification', description: 'Customer notification' }
        ]
    },
    apis: ['./src/services/rest/server.js']
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

PolicyDatabase.initialize();
CustomerDatabase.initialize();

/**
 * @swagger
 * /api/claims:
 *   post:
 *     summary: Submit a new insurance claim
 *     tags: [Claims]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - customerId
 *               - customerName
 *               - customerEmail
 *               - policyNumber
 *               - claimType
 *               - claimedAmount
 *               - description
 *             properties:
 *               customerId:
 *                 type: string
 *                 example: "CUST-001"
 *               customerName:
 *                 type: string
 *                 example: "John Doe"
 *               customerEmail:
 *                 type: string
 *                 example: "john.doe@email.com"
 *               customerPhone:
 *                 type: string
 *                 example: "+1-555-0123"
 *               policyNumber:
 *                 type: string
 *                 example: "POL-2024-001"
 *               claimType:
 *                 type: string
 *                 enum: [MEDICAL, AUTO, HOME, LIFE, TRAVEL]
 *                 example: "MEDICAL"
 *               claimedAmount:
 *                 type: number
 *                 example: 5000
 *               description:
 *                 type: string
 *                 example: "Hospital visit for emergency treatment"
 *     responses:
 *       201:
 *         description: Claim submitted successfully
 *       400:
 *         description: Missing required fields or invalid claim type
 *       500:
 *         description: Internal server error
 */
app.post('/api/claims', (req, res) => {
    try {
        const { customerId, customerName, customerEmail, customerPhone, policyNumber, claimType, claimedAmount, description } = req.body;

        if (!customerId || !customerName || !customerEmail || !policyNumber || !claimType || !claimedAmount || !description) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields'
            });
        }

        if (!Object.values(ClaimType).includes(claimType)) {
            return res.status(400).json({
                success: false,
                error: `Invalid claim type. Must be one of: ${Object.values(ClaimType).join(', ')}`
            });
        }

        const claim = new Claim({
            customerId,
            customerName,
            customerEmail,
            customerPhone,
            policyNumber,
            claimType,
            claimedAmount: parseFloat(claimedAmount),
            description
        });

        claim.addHistoryEntry(ClaimStatus.SUBMITTED, 'Claim submitted successfully', 'ClaimSubmissionService');

        ClaimDatabase.save(claim);

        console.log(`[REST] New claim submitted: ${claim.id}`);

        res.status(201).json({
            success: true,
            message: 'Claim submitted successfully',
            data: claim.toJSON()
        });
    } catch (error) {
        console.error('[REST] Error submitting claim:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

/**
 * @swagger
 * /api/claims:
 *   get:
 *     summary: Get all claims
 *     tags: [Claims]
 *     parameters:
 *       - in: query
 *         name: customerId
 *         schema:
 *           type: string
 *         description: Filter by customer ID
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *         description: Filter by claim status
 *     responses:
 *       200:
 *         description: List of claims
 *       500:
 *         description: Internal server error
 */
app.get('/api/claims', (req, res) => {
    try {
        let claims = ClaimDatabase.findAll();

        if (req.query.customerId) {
            claims = claims.filter(c => c.customerId === req.query.customerId);
        }
        if (req.query.status) {
            claims = claims.filter(c => c.status === req.query.status);
        }

        res.json({
            success: true,
            count: claims.length,
            data: claims.map(c => c.toJSON ? c.toJSON() : c)
        });
    } catch (error) {
        console.error('[REST] Error fetching claims:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

/**
 * @swagger
 * /api/claims/{id}:
 *   get:
 *     summary: Get a claim by ID
 *     tags: [Claims]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Claim ID
 *     responses:
 *       200:
 *         description: Claim details
 *       404:
 *         description: Claim not found
 *       500:
 *         description: Internal server error
 */
app.get('/api/claims/:id', (req, res) => {
    try {
        const claim = ClaimDatabase.findById(req.params.id);

        if (!claim) {
            return res.status(404).json({
                success: false,
                error: 'Claim not found'
            });
        }

        res.json({
            success: true,
            data: claim.toJSON ? claim.toJSON() : claim
        });
    } catch (error) {
        console.error('[REST] Error fetching claim:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

/**
 * @swagger
 * /api/claims/{id}/status:
 *   put:
 *     summary: Update claim status
 *     tags: [Claims]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Claim ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               status:
 *                 type: string
 *                 example: "APPROVED"
 *               message:
 *                 type: string
 *                 example: "Claim approved by manager"
 *     responses:
 *       200:
 *         description: Status updated successfully
 *       404:
 *         description: Claim not found
 *       500:
 *         description: Internal server error
 */
app.put('/api/claims/:id/status', (req, res) => {
    try {
        const claim = ClaimDatabase.findById(req.params.id);

        if (!claim) {
            return res.status(404).json({
                success: false,
                error: 'Claim not found'
            });
        }

        const { status, message } = req.body;
        claim.status = status;
        claim.addHistoryEntry(status, message || `Status updated to ${status}`, 'REST_API');
        claim.updatedAt = new Date();

        res.json({
            success: true,
            message: 'Status updated successfully',
            data: {
                id: claim.id,
                status: claim.status,
                updatedAt: claim.updatedAt
            }
        });
    } catch (error) {
        console.error('[REST] Error updating claim status:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

/**
 * @swagger
 * /api/policies/validate:
 *   post:
 *     summary: Validate a policy for claim submission
 *     tags: [Policies]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - policyNumber
 *               - claimType
 *               - claimedAmount
 *             properties:
 *               policyNumber:
 *                 type: string
 *                 example: "POL-2024-001"
 *               claimType:
 *                 type: string
 *                 enum: [MEDICAL, AUTO, HOME, LIFE, TRAVEL]
 *                 example: "MEDICAL"
 *               claimedAmount:
 *                 type: number
 *                 example: 5000
 *     responses:
 *       200:
 *         description: Policy validation result
 *       500:
 *         description: Internal server error
 */
app.post('/api/policies/validate', (req, res) => {
    try {
        const { policyNumber, claimType, claimedAmount } = req.body;

        const policy = PolicyDatabase.findByPolicyNumber(policyNumber);

        if (!policy) {
            return res.json({
                success: true,
                valid: false,
                reason: 'Policy not found',
                policyNumber
            });
        }

        if (!policy.isActive()) {
            return res.json({
                success: true,
                valid: false,
                reason: 'Policy is not active or has expired',
                policyNumber,
                policyStatus: policy.status
            });
        }

        if (!policy.coversClaimType(claimType)) {
            return res.json({
                success: true,
                valid: false,
                reason: `Policy does not cover claim type: ${claimType}`,
                policyNumber,
                coveredClaims: policy.coveredClaims
            });
        }

        if (claimedAmount > policy.coverageAmount) {
            return res.json({
                success: true,
                valid: true,
                warning: 'Claimed amount exceeds coverage. Maximum payable will be limited.',
                policyNumber,
                coverageAmount: policy.coverageAmount,
                claimedAmount,
                deductible: policy.deductible
            });
        }

        console.log(`[REST] Policy validated: ${policyNumber}`);

        res.json({
            success: true,
            valid: true,
            message: 'Policy is valid and covers the claim',
            policyNumber,
            coverageAmount: policy.coverageAmount,
            deductible: policy.deductible,
            policyType: policy.type
        });
    } catch (error) {
        console.error('[REST] Error validating policy:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

/**
 * @swagger
 * /api/policies/{policyNumber}:
 *   get:
 *     summary: Get policy details by policy number
 *     tags: [Policies]
 *     parameters:
 *       - in: path
 *         name: policyNumber
 *         required: true
 *         schema:
 *           type: string
 *         description: Policy number
 *         example: "POL-2024-001"
 *     responses:
 *       200:
 *         description: Policy details
 *       404:
 *         description: Policy not found
 *       500:
 *         description: Internal server error
 */
app.get('/api/policies/:policyNumber', (req, res) => {
    try {
        const policy = PolicyDatabase.findByPolicyNumber(req.params.policyNumber);

        if (!policy) {
            return res.status(404).json({
                success: false,
                error: 'Policy not found'
            });
        }

        res.json({
            success: true,
            data: policy.toJSON()
        });
    } catch (error) {
        console.error('[REST] Error fetching policy:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

/**
 * @swagger
 * /api/documents/review:
 *   post:
 *     summary: Review and validate claim documents
 *     tags: [Documents]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - claimId
 *               - documents
 *             properties:
 *               claimId:
 *                 type: string
 *                 example: "CLM-123456"
 *               documents:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     type:
 *                       type: string
 *                       enum: [medical_report, id_proof, claim_form, police_report, photos]
 *                       example: "medical_report"
 *                     fileName:
 *                       type: string
 *                       example: "medical_report.pdf"
 *                     url:
 *                       type: string
 *                       example: "https://storage.example.com/docs/medical_report.pdf"
 *     responses:
 *       200:
 *         description: Document review result
 *       404:
 *         description: Claim not found
 *       500:
 *         description: Internal server error
 */
app.post('/api/documents/review', (req, res) => {
    try {
        const { claimId, documents } = req.body;

        const claim = ClaimDatabase.findById(claimId);
        if (!claim) {
            return res.status(404).json({
                success: false,
                error: 'Claim not found'
            });
        }

        const requiredDocTypes = ['medical_report', 'id_proof', 'claim_form'];
        const providedDocTypes = documents.map(d => d.type);
        const missingDocs = requiredDocTypes.filter(d => !providedDocTypes.includes(d));

        const documentsValid = Math.random() > 0.1;

        if (missingDocs.length > 0) {
            claim.addHistoryEntry(ClaimStatus.DOCUMENTS_REQUESTED, `Missing documents: ${missingDocs.join(', ')}`, 'DocumentReviewService');
            ClaimDatabase.save(claim);

            return res.json({
                success: true,
                approved: false,
                reason: 'Missing required documents',
                missingDocuments: missingDocs,
                claimId
            });
        }

        if (!documentsValid) {
            claim.addHistoryEntry(ClaimStatus.DOCUMENTS_REJECTED, 'Documents failed validation', 'DocumentReviewService');
            ClaimDatabase.save(claim);

            return res.json({
                success: true,
                approved: false,
                reason: 'Documents failed validation checks',
                claimId
            });
        }

        claim.documents = documents;
        claim.addHistoryEntry(ClaimStatus.DOCUMENTS_APPROVED, 'All documents approved', 'DocumentReviewService');
        ClaimDatabase.save(claim);

        console.log(`[REST] Documents approved for claim: ${claimId}`);

        res.json({
            success: true,
            approved: true,
            message: 'All documents reviewed and approved',
            claimId,
            documentsCount: documents.length
        });
    } catch (error) {
        console.error('[REST] Error reviewing documents:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

/**
 * @swagger
 * /api/expert/assess:
 *   post:
 *     summary: Request expert assessment for a claim
 *     tags: [Expert]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - claimId
 *             properties:
 *               claimId:
 *                 type: string
 *                 example: "CLM-123456"
 *               expertId:
 *                 type: string
 *                 example: "EXP-001"
 *                 description: Optional expert ID. Auto-assigned if not provided.
 *     responses:
 *       200:
 *         description: Expert assessment result
 *       404:
 *         description: Claim not found
 *       500:
 *         description: Internal server error
 */
app.post('/api/expert/assess', (req, res) => {
    try {
        const { claimId, expertId } = req.body;

        const claim = ClaimDatabase.findById(claimId);
        if (!claim) {
            return res.status(404).json({
                success: false,
                error: 'Claim not found'
            });
        }

        const approved = Math.random() > 0.15;
        const expertComments = approved 
            ? 'Claim reviewed and found valid. All documentation in order. Recommend approval.'
            : 'Claim reviewed. Inconsistencies found in documentation. Recommend rejection.';

        claim.expertDecision = approved ? 'APPROVED' : 'REJECTED';
        claim.expertComments = expertComments;
        
        const newStatus = approved ? ClaimStatus.APPROVED : ClaimStatus.REJECTED;
        claim.addHistoryEntry(newStatus, expertComments, 'ExpertAssessmentService');
        ClaimDatabase.save(claim);

        console.log(`[REST] Expert assessment for claim ${claimId}: ${approved ? 'APPROVED' : 'REJECTED'}`);

        res.json({
            success: true,
            claimId,
            decision: approved ? 'APPROVED' : 'REJECTED',
            expertId: expertId || 'EXP-AUTO',
            comments: expertComments,
            assessmentDate: new Date().toISOString()
        });
    } catch (error) {
        console.error('[REST] Error in expert assessment:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

/**
 * @swagger
 * /api/compensation/calculate:
 *   post:
 *     summary: Calculate compensation amount for an approved claim
 *     tags: [Compensation]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - claimId
 *             properties:
 *               claimId:
 *                 type: string
 *                 example: "CLM-123456"
 *     responses:
 *       200:
 *         description: Compensation calculation result with breakdown
 *       400:
 *         description: Claim is not in valid state for compensation
 *       404:
 *         description: Claim or policy not found
 *       500:
 *         description: Internal server error
 */
app.post('/api/compensation/calculate', (req, res) => {
    try {
        const { claimId } = req.body;

        const claim = ClaimDatabase.findById(claimId);
        if (!claim) {
            return res.status(404).json({
                success: false,
                error: 'Claim not found'
            });
        }

        const allowedStatuses = [ClaimStatus.APPROVED, ClaimStatus.ELIGIBILITY_PASSED, ClaimStatus.DOCUMENTS_APPROVED];
        if (!allowedStatuses.includes(claim.status)) {
            return res.status(400).json({
                success: false,
                error: 'Claim is not in a valid state for compensation calculation.',
                currentStatus: claim.status,
                allowedStatuses
            });
        }
        
        if (claim.status !== ClaimStatus.APPROVED) {
            claim.addHistoryEntry(ClaimStatus.APPROVED, 'Claim approved for compensation', 'CompensationCalculationService');
        }

        const policy = PolicyDatabase.findByPolicyNumber(claim.policyNumber);
        if (!policy) {
            return res.status(404).json({
                success: false,
                error: 'Associated policy not found'
            });
        }

        let payableAmount = claim.claimedAmount;

        payableAmount = Math.max(0, payableAmount - policy.deductible);

        payableAmount = Math.min(payableAmount, policy.coverageAmount);

        claim.approvedAmount = payableAmount;
        claim.addHistoryEntry(claim.status, `Compensation calculated: $${payableAmount}`, 'CompensationCalculationService');
        ClaimDatabase.save(claim);

        console.log(`[REST] Compensation calculated for claim ${claimId}: $${payableAmount}`);

        res.json({
            success: true,
            claimId,
            claimedAmount: claim.claimedAmount,
            deductible: policy.deductible,
            coverageLimit: policy.coverageAmount,
            approvedAmount: payableAmount,
            calculationDetails: {
                originalAmount: claim.claimedAmount,
                afterDeductible: claim.claimedAmount - policy.deductible,
                finalAmount: payableAmount
            }
        });
    } catch (error) {
        console.error('[REST] Error calculating compensation:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

/**
 * @swagger
 * /api/payment/authorize:
 *   post:
 *     summary: Authorize payment for an approved claim
 *     tags: [Payment]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - claimId
 *             properties:
 *               claimId:
 *                 type: string
 *                 example: "CLM-123456"
 *     responses:
 *       200:
 *         description: Payment authorization result with transaction ID
 *       400:
 *         description: No approved amount set
 *       404:
 *         description: Claim not found
 *       500:
 *         description: Internal server error
 */
app.post('/api/payment/authorize', (req, res) => {
    try {
        const { claimId } = req.body;

        const claim = ClaimDatabase.findById(claimId);
        if (!claim) {
            return res.status(404).json({
                success: false,
                error: 'Claim not found'
            });
        }

        if (!claim.approvedAmount || claim.approvedAmount <= 0) {
            return res.status(400).json({
                success: false,
                error: 'No approved amount set. Calculate compensation first.',
                claimId
            });
        }

        const authorized = Math.random() > 0.05;

        if (!authorized) {
            claim.addHistoryEntry(ClaimStatus.PAYMENT_FAILED, 'Payment authorization failed', 'PaymentAuthorizationService');
            ClaimDatabase.save(claim);

            return res.json({
                success: true,
                authorized: false,
                reason: 'Payment authorization failed. Please retry.',
                claimId
            });
        }

        const transactionId = `TXN-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        
        claim.addHistoryEntry(ClaimStatus.PAYMENT_AUTHORIZED, `Payment authorized. Transaction: ${transactionId}`, 'PaymentAuthorizationService');
        ClaimDatabase.save(claim);

        console.log(`[REST] Payment authorized for claim ${claimId}: $${claim.approvedAmount}`);

        res.json({
            success: true,
            authorized: true,
            claimId,
            amount: claim.approvedAmount,
            transactionId,
            authorizationDate: new Date().toISOString(),
            message: 'Payment authorized successfully'
        });
    } catch (error) {
        console.error('[REST] Error authorizing payment:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

/**
 * @swagger
 * /api/notification/send:
 *   post:
 *     summary: Send notification to customer about claim status
 *     tags: [Notification]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - claimId
 *               - notificationType
 *               - message
 *             properties:
 *               claimId:
 *                 type: string
 *                 example: "CLM-123456"
 *               notificationType:
 *                 type: string
 *                 enum: [EMAIL, SMS, PUSH]
 *                 example: "EMAIL"
 *               message:
 *                 type: string
 *                 example: "Your claim has been approved. Payment will be processed within 3-5 business days."
 *     responses:
 *       200:
 *         description: Notification sent successfully
 *       404:
 *         description: Claim not found
 *       500:
 *         description: Internal server error
 */
app.post('/api/notification/send', (req, res) => {
    try {
        const { claimId, notificationType, message } = req.body;

        const claim = ClaimDatabase.findById(claimId);
        if (!claim) {
            return res.status(404).json({
                success: false,
                error: 'Claim not found'
            });
        }

        const notificationId = `NOTIF-${Date.now()}`;
        
        console.log(`[REST] Notification sent to ${claim.customerEmail}:`);
        console.log(`       Type: ${notificationType}`);
        console.log(`       Message: ${message}`);

        res.json({
            success: true,
            notificationId,
            claimId,
            recipient: {
                name: claim.customerName,
                email: claim.customerEmail,
                phone: claim.customerPhone
            },
            notificationType,
            message,
            sentAt: new Date().toISOString(),
            status: 'DELIVERED'
        });
    } catch (error) {
        console.error('[REST] Error sending notification:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

/**
 * @swagger
 * /api/claims/{id}/complete:
 *   post:
 *     summary: Mark a claim as completed
 *     tags: [Claims]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Claim ID
 *     responses:
 *       200:
 *         description: Claim marked as completed
 *       404:
 *         description: Claim not found
 *       500:
 *         description: Internal server error
 */
app.post('/api/claims/:id/complete', (req, res) => {
    try {
        const claim = ClaimDatabase.findById(req.params.id);

        if (!claim) {
            return res.status(404).json({
                success: false,
                error: 'Claim not found'
            });
        }

        claim.addHistoryEntry(ClaimStatus.COMPLETED, 'Claim processing completed', 'ClaimCompletionService');
        ClaimDatabase.save(claim);

        console.log(`[REST] Claim completed: ${claim.id}`);

        res.json({
            success: true,
            message: 'Claim marked as completed',
            data: claim.toJSON()
        });
    } catch (error) {
        console.error('[REST] Error completing claim:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

app.get('/health', (req, res) => {
    res.json({ status: 'healthy', service: 'REST API', timestamp: new Date().toISOString() });
});

app.get('/api-docs.json', (req, res) => {
    res.json(swaggerSpec);
});

app.listen(PORT, () => {
    console.log(`[REST API] Server running on http://localhost:${PORT}`);
    console.log(`[REST API] Swagger documentation: http://localhost:${PORT}/api-docs`);
});

module.exports = app;
