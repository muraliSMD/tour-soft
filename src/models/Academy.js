const mongoose = require('mongoose');
const crypto = require('crypto');

const academySchema = mongoose.Schema({
    tenantId: {
        type: String,
        required: true,
        unique: true,
        index: true,
        immutable: true,
        default: () => `ten_${crypto.randomBytes(6).toString('hex')}`
    },
    name: {
        type: String,
        required: [true, 'Please add an academy name'],
        trim: true
    },
    slug: {
        type: String,
        unique: true,
        lowercase: true,
        trim: true
    },
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    description: {
        type: String,
        maxlength: [1000, 'Description cannot be more than 1000 characters']
    },
    logo: {
        type: String, // URL to image
        default: 'no-photo.jpg'
    },
    bannerImage: {
        type: String // URL to image
    },
    gallery: [{
        type: String // URLs to images
    }],
    contactEmail: {
        type: String,
        match: [
            /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
            'Please add a valid email'
        ]
    },
    contactPhone: {
        type: String
    },
    website: {
        type: String,
        match: [
            /https?:\/\/(www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_\+.~#?&//=]*)/,
            'Please use a valid URL with HTTP or HTTPS'
        ]
    },
    mapLink: {
        type: String,
        trim: true,
        default: ''
    },
    location: {
        // GeoJSON Point
        type: {
            type: String,
            enum: ['Point']
        },
        coordinates: {
            type: [Number],
            index: '2dsphere'
        },
        formattedAddress: String,
        street: String,
        city: String,
        state: String,
        zipcode: String,
        country: String
    },
    socialLinks: {
        facebook: String,
        instagram: String,
        twitter: String,
        linkedin: String
    },
    sports: [{
        type: String,
        enum: ['Badminton'],
        default: 'Badminton'
    }],
    numberOfCourts: {
        type: Number,
        default: 2,
        min: [1, 'Academy must have at least 1 playing court'],
        max: [50, 'Number of courts cannot exceed 50']
    },
    isVerified: {
        type: Boolean,
        default: false
    },
    isActive: {
        type: Boolean,
        default: true,
        index: true
    },
    deactivatedAt: {
        type: Date,
        default: null
    },
    deactivatedReason: {
        type: String,
        trim: true,
        default: ''
    },
    activatedAt: {
        type: Date,
        default: null
    },
    // Server-managed subscription state (never editable via public/admin PUT /api/academies/[id])
    subscription: {
        plan: {
            type: String,
            enum: ['Basic', 'Pro'],
            default: 'Basic'
        },
        status: {
            type: String,
            enum: ['trial', 'active', 'past_due', 'expired', 'cancelled'],
            default: 'trial'
        },
        trialEndsAt: {
            type: Date,
            default: () => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
        },
        currentPeriodEnd: {
            type: Date,
            default: null
        },
        provider: {
            type: String,
            enum: ['none', 'razorpay', 'stripe', 'manual'],
            default: 'none'
        },
        providerCustomerId: { type: String, default: null },
        providerSubscriptionId: { type: String, default: null },
        lastPaymentId: { type: String, default: null },
        manuallyActivatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        },
        manuallyActivatedAt: {
            type: Date,
            default: null
        },
        manualNotes: {
            type: String,
            trim: true,
            default: ''
        }
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Slug generation moved to controller to avoid middleware errors
// academySchema.pre('save', ...);

// Cascade delete tournaments when a academy is deleted
academySchema.pre('remove', async function() {
    console.log(`Tournaments being removed from academy ${this._id}`);
    await this.model('Tournament').deleteMany({ academy: this._id });
});

// Reverse populate with tournaments
academySchema.virtual('tournaments', {
    ref: 'Tournament',
    localField: '_id',
    foreignField: 'academy',
    justOne: false
});

if (process.env.NODE_ENV === 'development' && mongoose.models.Academy) {
    delete mongoose.models.Academy;
}

module.exports = mongoose.models.Academy || mongoose.model('Academy', academySchema);
