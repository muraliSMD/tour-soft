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
    parentName: {
        type: String,
        trim: true,
        default: ''
    },
    parentWhatsapp: {
        type: String,
        trim: true,
        default: ''
    },
    joiningDate: {
        type: Date,
        default: Date.now
    },
    type: { // 'training' = Training Student, 'player' = Membership Player
        type: String,
        enum: ['training', 'player'],
        default: 'player',
        required: true
    },
    batch: {
        type: String,
        required: true,
        trim: true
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
    monthlyFee: {
        type: Number,
        default: 0,
        min: 0
    },
    fees: [{
        month: { type: String, required: true }, // e.g., "2026-12"
        amount: { type: Number, required: true, min: 0 },
        paidAmount: { type: Number, default: 0, min: 0 },
        status: { type: String, enum: ['paid', 'partial', 'pending'], default: 'pending' },
        paymentMethod: {
            type: String,
            enum: ['cash', 'upi', 'card', 'bank_transfer', 'other'],
            default: 'cash'
        },
        paidDate: { type: Date },
        remarks: { type: String, default: '' },
        lastNotifiedAt: { type: Date },
        notifyCount: { type: Number, default: 0 }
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
memberSchema.index({ tenantId: 1, type: 1, status: 1 });

if (process.env.NODE_ENV === 'development' && mongoose.models.Member) {
    delete mongoose.models.Member;
}

module.exports = mongoose.model('Member', memberSchema);
