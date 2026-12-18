const mongoose = require('mongoose');
const crypto = require('crypto');

const supportMessageSchema = mongoose.Schema({
    sender: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    senderName: {
        type: String,
        required: true,
        trim: true
    },
    senderRole: {
        type: String,
        enum: ['owner', 'admin', 'referee', 'player'],
        required: true
    },
    message: {
        type: String,
        required: true,
        trim: true,
        maxlength: 2000
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
}, { _id: true });

const supportTicketSchema = mongoose.Schema({
    ticketNumber: {
        type: String,
        unique: true,
        index: true,
        default: () => `TKT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
    },
    tenantId: {
        type: String,
        default: null,
        index: true
    },
    academy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Academy',
        default: null
    },
    academyName: {
        type: String,
        trim: true,
        default: ''
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    createdByName: {
        type: String,
        trim: true,
        default: ''
    },
    createdByEmail: {
        type: String,
        trim: true,
        default: ''
    },
    contactPhone: {
        type: String,
        trim: true,
        default: ''
    },
    subject: {
        type: String,
        required: [true, 'Please enter a subject'],
        trim: true,
        maxlength: 200
    },
    category: {
        type: String,
        enum: [
            'Subscription & Billing',
            'Academy / Tenant Access',
            'Tournament & Brackets',
            'Fees & WhatsApp',
            'Technical Bug',
            'Other'
        ],
        default: 'Other'
    },
    priority: {
        type: String,
        enum: ['low', 'medium', 'high', 'urgent'],
        default: 'medium'
    },
    description: {
        type: String,
        required: [true, 'Please describe the issue'],
        trim: true,
        maxlength: 3000
    },
    status: {
        type: String,
        enum: ['open', 'in_progress', 'resolved', 'closed'],
        default: 'open',
        index: true
    },
    messages: [supportMessageSchema],
    resolvedAt: {
        type: Date,
        default: null
    },
    lastReplyByRole: {
        type: String,
        default: ''
    },
    lastReplyAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true,
    collection: 'support_tickets'
});

supportTicketSchema.index({ status: 1, updatedAt: -1 });
supportTicketSchema.index({ tenantId: 1, updatedAt: -1 });

if (process.env.NODE_ENV === 'development' && mongoose.models.SupportTicket) {
    delete mongoose.models.SupportTicket;
}

module.exports = mongoose.models.SupportTicket || mongoose.model('SupportTicket', supportTicketSchema);
