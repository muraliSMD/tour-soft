const mongoose = require('mongoose');

const pendingRegistrationSchema = mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    passwordHash: {
        type: String,
        required: true
    },
    tokenHash: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    redirectUrl: {
        type: String,
        default: ''
    },
    academyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Academy',
        default: null
    },
    academyName: {
        type: String,
        trim: true,
        default: ''
    },
    expiresAt: {
        type: Date,
        required: true,
        index: { expires: 0 } // MongoDB TTL index auto-deletes expired unverified signups
    }
}, {
    timestamps: true
});

if (process.env.NODE_ENV === 'development' && mongoose.models.PendingRegistration) {
    delete mongoose.models.PendingRegistration;
}

module.exports = mongoose.models.PendingRegistration || mongoose.model('PendingRegistration', pendingRegistrationSchema);
