const mongoose = require('mongoose');

const activeSessionSchema = mongoose.Schema({
    sessionId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
        index: true
    },
    name: {
        type: String,
        default: ''
    },
    email: {
        type: String,
        default: ''
    },
    role: {
        type: String,
        enum: ['guest', 'owner', 'admin', 'referee', 'player'],
        default: 'guest',
        index: true
    },
    currentPath: {
        type: String,
        default: '/'
    },
    lastSeenAt: {
        type: Date,
        default: Date.now,
        index: { expires: 120 } // Auto-expire inactive sessions after 2 minutes
    }
}, {
    timestamps: true,
    collection: 'active_sessions'
});

if (process.env.NODE_ENV === 'development' && mongoose.models.ActiveSession) {
    delete mongoose.models.ActiveSession;
}

module.exports = mongoose.models.ActiveSession || mongoose.model('ActiveSession', activeSessionSchema);
