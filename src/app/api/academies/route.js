import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Academy from '@/models/Academy';
import User from '@/models/User';
import { protect } from '@/lib/auth';
import { generateTenantId } from '@/lib/tenant';
import { toSlug, RESERVED_SLUGS } from '@/lib/routes';
import { generateUniqueSlug } from '@/lib/slugs';

// GET /api/academies
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const isPublic = searchParams.get('public');

    await connectDB();
    
    let user;
    try {
        user = await protect(request);
    } catch (e) {
        // Not logged in
    }

    let query = {};

    if (user && !isPublic) {
         if (user.role === 'owner') {
            // Platform owner sees all academies
            query = {}; 
        } else if (user.role === 'admin' || user.role === 'referee') {
            // Strictly locked to their tenantId (with fallback to associatedAcademies)
            if (user.tenantId) {
                query = { tenantId: user.tenantId };
            } else {
                const userWithAssociations = await User.findById(user._id).select('associatedAcademies');
                const academyIds = userWithAssociations?.associatedAcademies?.map(a => a.academy) || [];
                query = {
                    $or: [
                        { owner: user._id },
                        { _id: { $in: academyIds } }
                    ]
                };
            }
        } else {
            // Player sees only active public academies
            query = { isActive: { $ne: false } };
        }
    } else {
        query = { isActive: { $ne: false } };
    }

    // Apply strict selection for public feed to avoid leaking sensitive internal fields (if any)
    const selectFields = user?.role === 'owner'
      ? 'tenantId name slug logo location sports isVerified isActive deactivatedAt deactivatedReason activatedAt subscription owner description gallery bannerImage'
      : 'tenantId name slug logo location sports isVerified isActive subscription.plan subscription.status owner description gallery bannerImage';

    const academies = await Academy.find(query)
      .select(selectFields)
      .sort({ createdAt: -1 });

    // Lazy backfill tenantId & slug for any pre-migration academy missing them
    for (const academy of academies) {
      const updates = {};
      if (!academy.tenantId) {
        const newTenantId = generateTenantId();
        updates.tenantId = newTenantId;
        academy.tenantId = newTenantId;
      }
      if (!academy.slug && academy.name) {
        const newSlug = await generateUniqueSlug(Academy, academy.name, {
          excludeId: academy._id,
          reserved: RESERVED_SLUGS,
          fallback: 'academy'
        });
        updates.slug = newSlug;
        academy.slug = newSlug;
      }
      if (Object.keys(updates).length > 0) {
        await Academy.updateOne({ _id: academy._id }, { $set: updates });
      }
    }

    return NextResponse.json({ success: true, count: academies.length, data: academies });
  } catch (error) {
     return NextResponse.json({ success: false, error: 'Server Error: ' + error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    await connectDB();
    const user = await protect(request);

    if (!user) {
      return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 401 });
    }

    // Strict Check: Only platform 'desc' or 'owner' can create academies
    // Here we use 'owner' as the platform level role
    if (user.role !== 'owner') {
        return NextResponse.json({ success: false, error: 'Only platform owners can create academies' }, { status: 403 });
    }

    const reqBody = await request.json();

    // Generate or validate custom slug
    const rawSlug = reqBody.slug ? toSlug(reqBody.slug) : toSlug(reqBody.name || '');
    if (!rawSlug) {
        return NextResponse.json({ success: false, error: 'Please provide a valid academy name or URL slug' }, { status: 400 });
    }
    if (RESERVED_SLUGS.has(rawSlug)) {
        return NextResponse.json({ success: false, error: `The slug "${rawSlug}" is reserved. Please choose another slug.` }, { status: 400 });
    }

    // Explicit allowlist prevents mass assignment of isVerified/subscription and strips blank optional fields
    const allowedFields = [
        'name',
        'description',
        'logo',
        'bannerImage',
        'gallery',
        'contactEmail',
        'contactPhone',
        'website',
        'mapLink',
        'location',
        'socialLinks',
        'sports',
        'numberOfCourts'
    ];
    const safePayload = {
        owner: user.id,
        tenantId: generateTenantId(),
        slug: rawSlug
    };
    for (const field of allowedFields) {
        if (reqBody[field] !== undefined) {
            if ((field === 'website' || field === 'contactEmail' || field === 'mapLink') && String(reqBody[field]).trim() === '') {
                continue;
            }
            if (field === 'mapLink') {
                const cleanMap = String(reqBody[field]).trim();
                if (!/^https?:\/\/.+/i.test(cleanMap)) {
                    return NextResponse.json({ success: false, error: 'Map location link must start with http:// or https://' }, { status: 400 });
                }
                safePayload[field] = cleanMap;
                continue;
            }
            if (field === 'numberOfCourts') {
                const parsed = Math.floor(Number(reqBody[field]));
                if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 50) {
                    safePayload[field] = parsed;
                }
                continue;
            }
            safePayload[field] = reqBody[field];
        }
    }

    const academy = await Academy.create(safePayload);

    // Update user to be owner of this academy
    await User.findByIdAndUpdate(user.id, {
      $push: {
        associatedAcademies: {
          academy: academy._id,
          role: 'owner'
        }
      }
    });

    return NextResponse.json({ success: true, data: academy }, { status: 201 });
  } catch (error) {
    if (error.code === 11000) {
      return NextResponse.json({ success: false, error: 'An academy with this URL slug already exists. Please choose a different slug.' }, { status: 400 });
    }
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
