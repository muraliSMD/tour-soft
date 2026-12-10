const mongoose = require('mongoose');

const attendanceSchema = mongoose.Schema({
    tenantId: {
        type: String,
        required: [true, 'Tenant ID is required'],
        index: true
    },
    date: {
        type: Date,
        required: true
    },
    batch: {
        type: String,
        enum: ['morning', 'evening_1', 'evening_2', 'special_training', 'evening'],
        required: true
    },
    records: [{
        member: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Member',
            required: true
        },
        status: {
            type: String,
            enum: ['present', 'absent'],
            default: 'absent'
        }
    }]
}, {
    timestamps: true
});

// Ensure only one attendance record per tenant, per batch, per day
attendanceSchema.index({ tenantId: 1, date: 1, batch: 1 }, { unique: true });

module.exports = mongoose.models.Attendance || mongoose.model('Attendance', attendanceSchema);
