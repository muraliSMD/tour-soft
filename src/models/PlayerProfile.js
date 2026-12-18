const mongoose = require('mongoose');

const playerProfileSchema = mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        unique: true,
        sparse: true
    },
    member: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Member',
        unique: true,
        sparse: true
    },
    academy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Academy',
        default: null
    },
    academyName: {
        type: String,
        trim: true,
        default: ''
    },
    tenantId: {
        type: String,
        index: true,
        default: null
    },
    name: {
        type: String,
        required: [true, 'Player name is required'],
        trim: true
    },
    slug: {
        type: String,
        unique: true,
        sparse: true,
        lowercase: true,
        trim: true,
        index: true
    },
    email: {
        type: String,
        lowercase: true,
        trim: true
    },
    phone: {
        type: String,
        default: ''
    },
    bio: {
        type: String,
        maxlength: 500,
        default: ''
    },
    sports: {
        type: [String],
        default: ['Badminton']
    },
    skillLevel: {
        type: String,
        enum: ['Beginner', 'Intermediate', 'Advanced', 'Pro'],
        default: 'Intermediate'
    },
    playingHand: {
        type: String,
        enum: ['Right', 'Left'],
        default: 'Right'
    },
    preferredCategory: {
        type: String,
        enum: ['Singles', 'Doubles', 'Mixed'],
        default: 'Singles'
    },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    country: { type: String, default: 'India' },
    matchesPlayed: { type: Number, default: 0 },
    matchesWon: { type: Number, default: 0 },
    matchesLost: { type: Number, default: 0 },
    tournamentsPlayed: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true }
}, {
    timestamps: true,
    collection: 'players' // Dedicated MongoDB collection separate from members & users
});

playerProfileSchema.index({ name: 1 });
playerProfileSchema.index({ academy: 1, isActive: 1 });
playerProfileSchema.index({ sports: 1 });

playerProfileSchema.pre('save', async function () {
    if (!this.name) return;
    if (this.isModified('name') || !this.slug) {
        const reserved = new Set(['profile', 'directory', 'tournaments', 'new', 'edit']);
        let base = String(this.name)
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9\s-]/g, '')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '');
        if (!base) base = 'player';
        if (reserved.has(base)) base = `${base}-player`;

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

if (process.env.NODE_ENV === 'development' && mongoose.models.PlayerProfile) {
    delete mongoose.models.PlayerProfile;
}

module.exports = mongoose.models.PlayerProfile || mongoose.model('PlayerProfile', playerProfileSchema);
