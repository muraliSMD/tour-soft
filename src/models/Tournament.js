const mongoose = require('mongoose');

const tournamentSchema = mongoose.Schema({
    tenantId: {
        type: String,
        required: [true, 'Tenant ID is required'],
        index: true
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'User'
    },
    academy: {
        type: mongoose.Schema.Types.ObjectId,
        required: false, // Optional for now to support legacy tournaments
        ref: 'Academy'
    },
    title: {
        type: String,
        required: [true, 'Please add a tournament title']
    },
    slug: {
        type: String,
        unique: true,
        sparse: true,
        lowercase: true,
        trim: true,
        index: true
    },
    game: {
        type: String,
        required: [true, 'Please select a game']
    },
    format: {
        type: String,
        required: [true, 'Please select a format']
    },
    event: {
        type: String,
        required: false
    },
    ageCategory: {
        type: String,
        trim: true,
        default: 'Open Age' // e.g. 'Open Age', 'U-9', 'U-11', 'U-13', 'U-15', 'U-17', 'U-19', 'Seniors (19+)', 'Veterans (35+)', 'Veterans (45+)'
    },
    ageCutoffDate: {
        type: Date,
        default: null
    },
    eligibilityCategory: {
        type: String,
        trim: true,
        default: 'Open' // e.g. 'Open', 'Beginner', 'Non-Medalist', 'Beginner & Non-Medalist', 'Intermediate', 'Medalist', 'Advanced / Pro'
    },
    registrationScope: {
        type: String,
        enum: ['open', 'city', 'internal'],
        default: 'open'
    },
    allowedCity: {
        type: String,
        trim: true,
        default: ''
    },
    startDate: {
        type: Date
    },
    endDate: {
        type: Date
    },
    startTime: {
        type: String,
        trim: true,
        default: '' // 24h format "HH:MM", e.g. "09:00"
    },
    endTime: {
        type: String,
        trim: true,
        default: '' // 24h format "HH:MM", e.g. "13:00"
    },
    status: {
        type: String,
        enum: ['Draft', 'Active', 'Completed'],
        default: 'Draft'
    },
    maxParticipants: {
        type: Number,
        default: 16
    },
    entryFee: {
        type: Number,
        default: 0,
        min: 0
    },
    termsAndConditions: {
        type: String,
        trim: true,
        default: ''
    }
}, {
    timestamps: true
});

tournamentSchema.index({ tenantId: 1, status: 1 });
tournamentSchema.index({ tenantId: 1, createdAt: -1 });

// Auto-generate a unique URL slug from title on create or title change
tournamentSchema.pre('save', async function () {
    if (!this.title) return;
    if (this.isModified('title') || !this.slug) {
        const reserved = new Set(['create', 'community', 'new', 'edit']);
        let base = String(this.title)
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9\s-]/g, '')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '');
        if (!base) base = 'tournament';
        if (reserved.has(base)) base = `${base}-tournament`;

        let candidate = base;
        let suffix = 2;
        const Model = this.constructor;
        while (await Model.exists({ slug: candidate, _id: { $ne: this._id } })) {
            candidate = `${base}-${suffix}`;
            suffix += 1;
        }
        this.slug = candidate;
    }
});

// Force re-compilation of the model to ensure new fields (startDate, endDate) are picked up
// This fixes the issue where Next.js caches the old schema
if (process.env.NODE_ENV === 'development' && mongoose.models.Tournament) {
    delete mongoose.models.Tournament;
}

module.exports = mongoose.model('Tournament', tournamentSchema);
