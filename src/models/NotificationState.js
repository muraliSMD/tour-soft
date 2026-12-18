const mongoose = require('mongoose');

const notificationStateSchema = mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true,
        index: true
    },
    readIds: [{
        type: String
    }],
    clearedIds: [{
        type: String
    }]
}, {
    timestamps: true,
    collection: 'notification_states'
});

if (process.env.NODE_ENV === 'development' && mongoose.models.NotificationState) {
    delete mongoose.models.NotificationState;
}

module.exports = mongoose.models.NotificationState || mongoose.model('NotificationState', notificationStateSchema);
