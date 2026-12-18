const mongoose = require('mongoose');

const notificationSchema = mongoose.Schema({
    type: {
        type: String,
        enum: [
            'tournament_registration',
            'community_tournament',
            'fee_unpaid',
            'support_ticket',
            'support_reply',
            'match',
            'demo'
        ],
        required: true
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    message: {
        type: String,
        required: true,
        trim: true
    },
    href: {
        type: String,
        default: '/dashboard'
    },
    // Optional targeting fields:
    // - targetUsers: specific user IDs (e.g., the particular tournament admin or ticket creator)
    // - targetRoles: role-based broadcast (e.g., ['owner'] for Super Admin, ['admin'] for all academies)
    // - targetTenantId: scoped to a specific academy tenant
    // - excludeTenantId: broadcast to all academies EXCEPT the host academy
    targetUsers: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    targetRoles: [{
        type: String,
        enum: ['owner', 'admin', 'referee', 'player']
    }],
    targetTenantId: {
        type: String,
        default: null,
        index: true
    },
    excludeTenantId: {
        type: String,
        default: null
    },
    // Optional metadata for tournament link sharing
    tournamentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tournament',
        default: null
    },
    sharePath: { type: String, default: '' },
    tournamentTitle: { type: String, default: '' },
    academyName: { type: String, default: '' },
    // Per-user read / dismissed tracking
    readBy: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    dedupeKey: {
        type: String,
        index: true,
        sparse: true
    }
}, {
    timestamps: true
});

notificationSchema.index({ createdAt: -1 });
notificationSchema.index({ targetUsers: 1, createdAt: -1 });
notificationSchema.index({ targetRoles: 1, createdAt: -1 });

if (process.env.NODE_ENV === 'development' && mongoose.models.Notification) {
    delete mongoose.models.Notification;
}

module.exports = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
