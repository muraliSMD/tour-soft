import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Academy from '@/models/Academy';
import User from '@/models/User';
import Tournament from '@/models/Tournament';
import Match from '@/models/Match';
import Registration from '@/models/Registration';
import Member from '@/models/Member';
import Attendance from '@/models/Attendance';
import { protect } from '@/lib/auth';
import { RESERVED_SLUGS } from '@/lib/routes';
import { generateUniqueSlug } from '@/lib/slugs';

function buildAcademyLookup(id) {
  if (id.match(/^[0-9a-fA-F]{24}$/)) return { _id: id };
  if (id.startsWith('ten_')) return { tenantId: id };
  return { slug: id };
}

export async function GET(request, { params }) {
  try {
    await connectDB();
    const { id } = await params; // id can be _id or slug

    let query = {};
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
        query = { _id: id };
    } else if (id.startsWith('ten_')) {
        query = { tenantId: id };
    } else {
        query = { slug: id };
    }

    const academy = await Academy.findOne(query).populate('owner', 'name email');

    if (!academy) {
      return NextResponse.json({ success: false, error: 'Academy not found' }, { status: 404 });
    }

    if (!academy.slug && academy.name) {
      const newSlug = await generateUniqueSlug(Academy, academy.name, {
        excludeId: academy._id,
        reserved: RESERVED_SLUGS,
        fallback: 'academy'
      });
      await Academy.updateOne({ _id: academy._id }, { $set: { slug: newSlug } });
      academy.slug = newSlug;
    }

    return NextResponse.json({ success: true, data: academy });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Server Error' }, { status: 500 });
  }
}

export async function PUT(request, { params }) {
  try {
    await connectDB();
    
    let user;
    try {
        user = await protect(request);
    } catch (e) {
        return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 401 });
    }

    const { id } = await params;

    if (!user) {
      return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 401 });
    }

    let academy = await Academy.findOne(buildAcademyLookup(id));

    if (!academy) {
      return NextResponse.json({ success: false, error: 'Academy not found' }, { status: 404 });
    }

    const academyId = academy._id.toString();

    // Check ownership or same-tenant admin rights
    let isAuthorized = user.role === 'owner' || academy.owner.toString() === user.id;
    
    if (!isAuthorized && user.role === 'admin') {
        if (user.tenantId && user.tenantId === academy.tenantId) {
            isAuthorized = true;
        } else {
            const freshUser = await User.findById(user.id);
            const isAdmin = freshUser.associatedAcademies.some(
                a => a.academy.toString() === academyId && ['admin'].includes(a.role)
            );
            if (isAdmin) isAuthorized = true;
        }
    }

    if (!isAuthorized) {
        return NextResponse.json({ success: false, error: 'Not authorized to update this academy' }, { status: 403 });
    }

    const reqBody = await request.json();

    // Explicit field allowlist — prevents mass assignment of tenantId, owner, isVerified, or subscription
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
    const safeUpdate = {};
    const unsetFields = {};
    for (const field of allowedFields) {
        if (reqBody[field] !== undefined) {
            if ((field === 'website' || field === 'contactEmail' || field === 'mapLink') && String(reqBody[field]).trim() === '') {
                unsetFields[field] = 1;
                continue;
            }
            if (field === 'mapLink') {
                const cleanMap = String(reqBody[field]).trim();
                if (!/^https?:\/\/.+/i.test(cleanMap)) {
                    return NextResponse.json({ success: false, error: 'Map location link must start with http:// or https://' }, { status: 400 });
                }
                safeUpdate[field] = cleanMap;
                continue;
            }
            if (field === 'numberOfCourts') {
                const parsed = Math.floor(Number(reqBody[field]));
                if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 50) {
                    safeUpdate[field] = parsed;
                }
                continue;
            }
            safeUpdate[field] = reqBody[field];
        }
    }

    if (safeUpdate.name && String(safeUpdate.name).trim() && String(safeUpdate.name).trim() !== academy.name) {
        safeUpdate.slug = await generateUniqueSlug(Academy, safeUpdate.name, {
            excludeId: academy._id,
            reserved: RESERVED_SLUGS,
            fallback: 'academy'
        });
    } else if (!academy.slug && academy.name) {
        safeUpdate.slug = await generateUniqueSlug(Academy, academy.name, {
            excludeId: academy._id,
            reserved: RESERVED_SLUGS,
            fallback: 'academy'
        });
    }

    const updateOps = {};
    if (Object.keys(safeUpdate).length > 0) updateOps.$set = safeUpdate;
    if (Object.keys(unsetFields).length > 0) updateOps.$unset = unsetFields;

    academy = await Academy.findByIdAndUpdate(academy._id, updateOps, {
      new: true,
      runValidators: true
    });

    return NextResponse.json({ success: true, data: academy });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    await connectDB();
    
    let user;
    try {
        user = await protect(request);
    } catch (e) {
        return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 401 });
    }

    const { id } = await params;

    let academy = await Academy.findOne(buildAcademyLookup(id));

    if (!academy) {
      return NextResponse.json({ success: false, error: 'Academy not found' }, { status: 404 });
    }

    // Strict check: ONLY Platform Owner can delete an academy (Academy Admins cannot delete)
    const isOwner = user.role === 'owner' && academy.owner.toString() === user.id;
    
    if (!isOwner) {
        return NextResponse.json({ success: false, error: 'Only the Platform Owner can delete an academy' }, { status: 403 });
    }

    // Cascade delete all tenant-scoped records and clean up user associations
    const tenantFilter = academy.tenantId ? { tenantId: academy.tenantId } : { academy: academy._id };
    await Promise.all([
        Tournament.deleteMany({ $or: [{ academy: academy._id }, ...(academy.tenantId ? [{ tenantId: academy.tenantId }] : [])] }),
        Match.deleteMany(tenantFilter),
        Registration.deleteMany(tenantFilter),
        Member.deleteMany(tenantFilter),
        Attendance.deleteMany(tenantFilter),
        User.updateMany(
            { 'associatedAcademies.academy': academy._id },
            { $pull: { associatedAcademies: { academy: academy._id } } }
        ),
        ...(academy.tenantId ? [User.updateMany({ tenantId: academy.tenantId, role: { $ne: 'owner' } }, { $set: { tenantId: null } })] : [])
    ]);

    await Academy.findByIdAndDelete(academy._id);

    return NextResponse.json({ success: true, message: 'Academy deleted successfully' });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
