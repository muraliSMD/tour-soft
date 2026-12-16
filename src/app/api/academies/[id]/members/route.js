import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import User from '@/models/User';
import Academy from '@/models/Academy';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { protect } from '@/lib/auth';
import { hashOtp } from '@/lib/mailer';

function buildAcademyLookup(id) {
    if (id.match(/^[0-9a-fA-F]{24}$/)) return { _id: id };
    if (id.startsWith('ten_')) return { tenantId: id };
    return { slug: id };
}

export async function GET(request, { params }) {
  try {
    await connectDB();
    const { id } = await params;
    
    let user;
    try {
        user = await protect(request);
    } catch (e) {
        return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 401 });
    }
    
    if (!user) return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 401 });

    const academy = await Academy.findOne(buildAcademyLookup(id));
    if (!academy) {
        return NextResponse.json({ success: false, error: 'Academy not found' }, { status: 404 });
    }

    // Only platform owner or staff belonging to this academy's tenant can view staff list
    if (user.role !== 'owner') {
        if (!['admin', 'referee'].includes(user.role) || user.tenantId !== academy.tenantId) {
            return NextResponse.json({ success: false, error: 'Forbidden: cross-tenant access denied' }, { status: 403 });
        }
    }

    const academyId = academy._id.toString();

    // Find users who belong to this tenant or have this academy in associatedAcademies
    const members = await User.find({
        $or: [
            { tenantId: academy.tenantId },
            { 'associatedAcademies.academy': academy._id }
        ]
    }).select('name email role tenantId associatedAcademies');

    // Filter the output to clean up structure
    const cleanedMembers = members.map(m => {
        const association = m.associatedAcademies?.find(a => a.academy.toString() === academyId);
        return {
            _id: m._id,
            name: m.name,
            email: m.email,
            tenantId: m.tenantId,
            role: association?.role || m.role || 'admin'
        };
    });

    return NextResponse.json({ success: true, data: cleanedMembers });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Server Error' }, { status: 500 });
  }
}

export async function POST(request, { params }) {
    try {
      await connectDB();
      const { id } = await params;
      
      let user;
      try {
          user = await protect(request);
      } catch (e) {
          return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 401 });
      }
  
      if (!user) {
        return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 401 });
      }

      // Verify requester is Owner of this academy
      const academy = await Academy.findOne(buildAcademyLookup(id));
      if (!academy) {
          return NextResponse.json({ success: false, error: 'Academy not found' }, { status: 404 });
      }
      const academyId = academy._id.toString();

      const isOwner = academy.owner.toString() === user._id.toString();

      if (!isOwner) {
          return NextResponse.json({ success: false, error: 'Only the Academy Owner can add new admins' }, { status: 403 });
      }

      const { email, role, otp, otpToken } = await request.json();
      const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      if (!normalizedEmail) {
          return NextResponse.json({ success: false, error: 'Valid email is required' }, { status: 400 });
      }

      // Find user to invite
      let userToInvite = await User.findOne({ email: normalizedEmail });
      let isNewUser = false;

      let tempPassword = null;
      if (!userToInvite) {
          // Require stateless verified 6-digit Email OTP when creating a new Admin account
          const cleanOtp = typeof otp === 'string' ? otp.trim() : '';
          const cleanToken = typeof otpToken === 'string' ? otpToken.trim() : '';
          if (!/^\d{6}$/.test(cleanOtp) || !cleanToken) {
              return NextResponse.json(
                  { success: false, error: 'Please send and enter a valid 6-digit Email OTP to create a new Admin account.' },
                  { status: 400 }
              );
          }
          let decoded;
          try {
              decoded = jwt.verify(cleanToken, process.env.JWT_SECRET);
          } catch {
              return NextResponse.json(
                  { success: false, error: 'OTP expired. Please send a new 6-digit OTP.' },
                  { status: 400 }
              );
          }
          if (decoded?.purpose !== 'admin-create' || decoded.email !== normalizedEmail) {
              return NextResponse.json(
                  { success: false, error: 'OTP does not match this email address. Please send a new OTP.' },
                  { status: 400 }
              );
          }
          const actualBuf = Buffer.from(hashOtp(cleanOtp), 'utf8');
          const expectedBuf = Buffer.from(String(decoded.otpHash || ''), 'utf8');
          if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
              return NextResponse.json({ success: false, error: 'Invalid 6-digit OTP code.' }, { status: 400 });
          }

          // Generate a strong random one-time temporary password (never hardcoded)
          try {
             const cryptoMod = await import('crypto');
             tempPassword = cryptoMod.randomBytes(9).toString('base64url');
             userToInvite = await User.create({
                 name: normalizedEmail.split('@')[0],
                 email: normalizedEmail,
                 password: await import('bcryptjs').then(bcrypt => bcrypt.hash(tempPassword, 10)),
                 role: role || 'admin',
                 tenantId: academy.tenantId,
                 isActive: true
             });
             isNewUser = true;
          } catch(err) {
               return NextResponse.json({ success: false, error: 'Failed to create new user account: ' + err.message }, { status: 500 });
          }
      }

      // Check if user already belongs to a DIFFERENT tenant (enforce single-tenant lock for admin/referee)
      if (userToInvite.role !== 'owner' && userToInvite.tenantId && userToInvite.tenantId !== academy.tenantId) {
           return NextResponse.json({ success: false, error: 'User already belongs to another academy tenant' }, { status: 400 });
      }

      // Check if already a member
      const isMember = userToInvite.associatedAcademies?.some(a => a.academy.toString() === academyId);
      if (isMember) {
           return NextResponse.json({ success: false, error: 'User is already a member of this academy' }, { status: 400 });
      }

      // Prepare updates
      const updateData = {
          $push: {
              associatedAcademies: {
                  academy: academy._id,
                  role: role || 'admin'
              }
          }
      };

      // Lock user to this academy's tenantId (unless platform owner)
      if (userToInvite.role !== 'owner') {
          updateData.tenantId = academy.tenantId;
      }

      // Upgrade top-level role if currently just a player
      if (userToInvite.role === 'player' || userToInvite.role === 'user') {
          updateData.role = role || 'admin';
      }

      // Add to associatedAcademies and update role
      await User.findByIdAndUpdate(userToInvite._id, updateData);

      return NextResponse.json({ 
          success: true, 
          message: isNewUser
              ? `User created and added as Admin. Temporary password (share securely & change on first login): ${tempPassword}`
              : 'User added successfully' 
      });
    } catch (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function DELETE(request, { params }) {
    try {
        await connectDB();
        const { id } = await params;
        
        let user;
        try {
            user = await protect(request);
        } catch (e) {
            return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 401 });
        }

        // 1. Verify Requestor Permissions (Must be Owner of Academy)
        const academy = await Academy.findOne(buildAcademyLookup(id));
        if (!academy) {
            return NextResponse.json({ success: false, error: 'Academy not found' }, { status: 404 });
        }

        if (academy.owner.toString() !== user._id.toString()) {
             return NextResponse.json({ success: false, error: 'Only the Owner can remove admins' }, { status: 403 });
        }

        const { userId } = await request.json();

        if (!userId) {
            return NextResponse.json({ success: false, error: 'User ID is required' }, { status: 400 });
        }

        if (userId === academy.owner.toString()) {
            return NextResponse.json({ success: false, error: 'Cannot remove the owner' }, { status: 400 });
        }

        // 2. Remove Academy from User's associatedAcademies
        const userToRemove = await User.findById(userId);
        if (!userToRemove) {
            return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
        }

        await User.findByIdAndUpdate(userId, {
            $pull: {
                associatedAcademies: { academy: academy._id }
            }
        });

        // 3. Logic Check: If user has no more associated academies, revert role to 'player'
        // We need to re-fetch to see the updated list, or just check userToRemove's list minus 1
        // Safest is to fetch again or checking the logic below:
        const updatedUser = await User.findById(userId);
        if (updatedUser.associatedAcademies.length === 0 && updatedUser.role !== 'owner') {
            updatedUser.role = 'player';
            updatedUser.tenantId = null;
            await updatedUser.save();
        } else if (updatedUser.tenantId === academy.tenantId && updatedUser.role !== 'owner') {
            updatedUser.tenantId = null;
            await updatedUser.save();
        }

        return NextResponse.json({ success: true, message: 'Admin removed successfully' });

    } catch (error) {
        console.error(error);
        return NextResponse.json({ success: false, error: error.message || 'Server Error' }, { status: 500 });
    }
}
