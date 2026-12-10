const mongoose = require('mongoose');

const memberSchema = mongoose.Schema({
    tenantId: {
        type: String,
        required: [true, 'Tenant ID is required'],
        index: true
    },
    academy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Academy',
        required: false
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true // The admin/owner who manages this member
    },
    name: {
        type: String,
        required: true
    },
    email: {
        type: String,
    },
    phone: {
        type: String
    },
    joiningDate: {
        type: Date,
        default: Date.now
    },
    type: { // Distinction for attendance
        type: String,
        enum: ['training', 'player'], 
        default: 'player',
        required: true
    },
    batch: {
        type: String,
        enum: ['morning', 'evening_1', 'evening_2', 'special_training', 'evening'],
        required: true
    },
    category: {
        type: String,
        enum: ['children', 'adult'],
        required: true
    },
    status: {
        type: String,
        enum: ['active', 'inactive'],
        default: 'active'
    },
    fees: [{
        month: { type: String, required: true }, // e.g., "2026-01"
        amount: { type: Number, required: true },
        status: { type: String, enum: ['paid', 'pending'], default: 'pending' },
        paidDate: { type: Date }
    }],
    notes: {
        type: String,
        default: ''
    }
}, {
    timestamps: true
});

memberSchema.index({ tenantId: 1, name: 1 });
memberSchema.index({ tenantId: 1, batch: 1, status: 1 });

module.exports = mongoose.models.Member || mongoose.model('Member', memberSchema);
