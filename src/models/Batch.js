const mongoose = require('mongoose');

const batchSchema = mongoose.Schema({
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
    name: {
        type: String,
        required: [true, 'Batch name is required'],
        trim: true
    },
    startTime: {
        type: String,
        required: [true, 'Start time is required'],
        trim: true
    },
    endTime: {
        type: String,
        required: [true, 'End time is required'],
        trim: true
    },
    label: {
        type: String,
        required: true,
        trim: true
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: false
    }
}, {
    timestamps: true
});

batchSchema.index({ tenantId: 1, label: 1 }, { unique: true });

if (process.env.NODE_ENV === 'development' && mongoose.models.Batch) {
    delete mongoose.models.Batch;
}

module.exports = mongoose.models.Batch || mongoose.model('Batch', batchSchema);
