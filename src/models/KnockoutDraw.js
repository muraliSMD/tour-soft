const mongoose = require('mongoose');

const drawSlotSchema = new mongoose.Schema({
    slotNumber: { type: Number, required: true }, // 1..bracketSize
    participantId: { type: String, default: null }, // Registration._id or synthetic ID
    name: { type: String, required: true },
    rankingPoints: { type: Number, default: 0 },
    seed: { type: Number, default: null },
    isBye: { type: Boolean, default: false },
    byeOrder: { type: Number, default: null } // 1..byeCount (higher = closer to bottom, replaced first)
}, { _id: false });

const drawMatchSideSchema = new mongoose.Schema({
    participantId: { type: String, default: null },
    name: { type: String, default: 'TBD' },
    rankingPoints: { type: Number, default: 0 },
    seed: { type: Number, default: null },
    isBye: { type: Boolean, default: false }
}, { _id: false });

const drawMatchSchema = new mongoose.Schema({
    matchNumber: { type: Number, required: true },
    round: { type: Number, required: true },
    roundName: { type: String, required: true },
    positionInRound: { type: Number, required: true }, // 1-based index within round
    slot1Number: { type: Number, default: null },
    slot2Number: { type: Number, default: null },
    team1: { type: drawMatchSideSchema, required: true },
    team2: { type: drawMatchSideSchema, required: true },
    isByeMatch: { type: Boolean, default: false },
    status: {
        type: String,
        enum: ['pending', 'in-progress', 'completed', 'bye'],
        default: 'pending'
    },
    winner: {
        type: String,
        enum: ['team1', 'team2', null],
        default: null
    },
    qualifiedPlayer: {
        participantId: { type: String, default: null },
        name: { type: String, default: null }
    },
    matchId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Match',
        default: null
    }
}, { _id: false });

const revisionEntrySchema = new mongoose.Schema({
    action: { type: String, required: true },
    summary: { type: String, required: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedByName: { type: String, default: 'Admin' },
    timestamp: { type: Date, default: Date.now }
}, { _id: false });

const knockoutDrawSchema = new mongoose.Schema({
    tenantId: {
        type: String,
        required: true,
        index: true
    },
    tournament: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tournament',
        required: true,
        index: true
    },
    category: {
        type: String,
        required: true,
        trim: true
    },
    status: {
        type: String,
        enum: ['draft', 'published'],
        default: 'draft'
    },
    bracketSize: {
        type: Number,
        required: true
    },
    totalRounds: {
        type: Number,
        required: true
    },
    playerCount: {
        type: Number,
        required: true
    },
    byeCount: {
        type: Number,
        required: true,
        default: 0
    },
    slots: [drawSlotSchema],
    matches: [drawMatchSchema],
    publishedAt: {
        type: Date,
        default: null
    },
    publishedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },
    revisionHistory: [revisionEntrySchema]
}, {
    timestamps: true
});

knockoutDrawSchema.index({ tournament: 1, category: 1 }, { unique: true });

if (process.env.NODE_ENV === 'development' && mongoose.models.KnockoutDraw) {
    delete mongoose.models.KnockoutDraw;
}

const KnockoutDraw = mongoose.models.KnockoutDraw || mongoose.model('KnockoutDraw', knockoutDrawSchema);
module.exports = KnockoutDraw;
