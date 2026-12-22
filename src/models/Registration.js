const mongoose = require('mongoose');

const registrationSchema = mongoose.Schema({
    tenantId: {
        type: String,
        required: [true, 'Tenant ID is required'],
        index: true
    },
    tournament: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'Tournament'
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        required: false,
        ref: 'User'
    },
    teamName: {
        type: String,
        required: [true, 'Please add a team name']
    },
    city: {
        type: String,
        required: false
    },
    teamMembers: [{
        name: { type: String, required: true },
        email: { type: String },
        phone: { type: String },
        dateOfBirth: { type: Date },
        age: { type: Number },
        inviteStatus: {
            type: String,
            enum: ['accepted', 'pending', 'declined'],
            default: 'accepted'
        },
        respondedAt: {
            type: Date,
            default: null
        }
    }],
    paymentStatus: {
        type: String,
        enum: ['pending', 'completed', 'failed'],
        default: 'pending'
    },
    paymentMethod: {
        type: String,
        enum: ['manual', 'online'],
        required: false
    },
    paymentAmount: {
        type: Number,
        required: true
    },
    registrationDate: {
        type: Date,
        default: Date.now
    },
    status: {
        type: String,
        enum: ['pending', 'approved', 'rejected'],
        default: 'pending'
    },
    notes: {
        type: String
    },
    paidBy: {
        type: String // Admin name who marked as paid manually
    },
    paidAt: {
        type: Date
    },
    transactionId: {
        type: String // For online payments
    }
}, {
    timestamps: true
});

registrationSchema.index({ tenantId: 1, tournament: 1 });

module.exports = mongoose.models.Registration || mongoose.model('Registration', registrationSchema);
