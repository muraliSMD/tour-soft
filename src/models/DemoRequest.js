const mongoose = require('mongoose');

const demoRequestSchema = mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Please provide your full name'],
        trim: true
    },
    email: {
        type: String,
        required: [true, 'Please provide your email address'],
        lowercase: true,
        trim: true
    },
    phone: {
        type: String,
        required: [true, 'Please provide your phone number'],
        trim: true
    },
    academyName: {
        type: String,
        required: [true, 'Please provide your academy or club name'],
        trim: true
    },
    city: {
        type: String,
        required: [true, 'Please provide your city'],
        trim: true
    },
    plan: {
        type: String,
        enum: ['Basic', 'Pro'],
        required: [true, 'Please select a plan'],
        default: 'Pro'
    },
    preferredDate: {
        type: String,
        default: ''
    },
    message: {
        type: String,
        maxlength: 1000,
        default: ''
    },
    status: {
        type: String,
        enum: ['new', 'contacted', 'demo_scheduled', 'converted', 'closed'],
        default: 'new'
    },
    ownerNotes: {
        type: String,
        default: ''
    }
}, {
    timestamps: true,
    collection: 'demo_requests'
});

demoRequestSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.models.DemoRequest || mongoose.model('DemoRequest', demoRequestSchema);
