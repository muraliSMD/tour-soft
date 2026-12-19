const mongoose = require('mongoose');

const matchSchema = mongoose.Schema({
    tenantId: {
        type: String,
        required: [true, 'Tenant ID is required'],
        index: true
    },
    tournament: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'Tournament'
    },
    matchNumber: {
        type: Number,
        required: true
    },
    courtNumber: {
        type: Number,
        default: null,
        min: 1
    },
    round: {
        type: Number,
        default: 1
    },
    group: {
        type: String,
        default: null // e.g., "Group A", "Group B"
    },
    type: {
        type: String,
        enum: ['League', 'Knockout'],
        default: 'Knockout'
    },
    team1: {
        name: { type: String, required: true },
        score: { type: Number, default: 0 }
    },
    team2: {
        name: { type: String, required: true },
        score: { type: Number, default: 0 }
    },
    referee: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: false
    },
    status: {
        type: String,
        enum: ['pending', 'in-progress', 'completed'],
        default: 'pending'
    },
    targetScore: {
        type: Number,
        required: true,
        default: 21
    },
    targetScoreConfirmed: {
        type: Boolean,
        default: false
    },
    winner: {
        type: String,
        enum: ['team1', 'team2', null],
        default: null
    },
    isBye: {
        type: Boolean,
        default: false
    },
    drawCategory: {
        type: String,
        default: null
    },
    drawPosition: {
        type: Number,
        default: null
    },
    scoreHistory: [{
        team: { type: String, enum: ['team1', 'team2'] },
        score: { type: Number },
        timestamp: { type: Date, default: Date.now }
    }],
    startedAt: {
        type: Date,
        default: null
    },
    endedAt: {
        type: Date,
        default: null
    },
    elapsedSeconds: {
        type: Number,
        default: 0,
        min: 0
    },
    timerRunning: {
        type: Boolean,
        default: false
    },
    timerStartedAt: {
        type: Date,
        default: null
    },
    autoPaused: {
        type: Boolean,
        default: false
    },
    autoPausedAt: {
        type: Date,
        default: null
    }
}, {
    timestamps: true
});

matchSchema.index({ tenantId: 1, tournament: 1 });
matchSchema.index({ tenantId: 1, referee: 1 });

// Force recompilation to ensure schema updates are picked up in dev
if (process.env.NODE_ENV === 'development' && mongoose.models.Match) {
    delete mongoose.models.Match;
}

const Match = mongoose.models.Match || mongoose.model('Match', matchSchema);
module.exports = Match;
