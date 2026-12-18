import jwt from 'jsonwebtoken';
import User from '@/models/User';
import Academy from '@/models/Academy';
import connectDB from '@/lib/db';

export const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      role: user.role,
      tenantId: user.tenantId || null
    },
    process.env.JWT_SECRET,
    { expiresIn: '30d' }
  );
};

export const protect = async (req) => {
  let token;

  if (
    req.headers.get('authorization') &&
    req.headers.get('authorization').startsWith('Bearer')
  ) {
    try {
      // Get token from header
      token = req.headers.get('authorization').split(' ')[1];

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      await connectDB();
      // Get user from the token
      const user = await User.findById(decoded.id).select('-password');
      
      if (!user) {
         throw new Error('Not authorized, user not found');
      }

      if (user.isActive === false) {
         throw new Error('Not authorized, account is disabled');
      }

      // Block active sessions of academy admins / internal staff when their academy tenant is deactivated
      if (user.role === 'admin' || user.role === 'referee') {
        let academy = null;
        if (user.tenantId) {
          academy = await Academy.findOne({ tenantId: user.tenantId }).select('isActive name');
        } else if (user.associatedAcademies?.length > 0) {
          academy = await Academy.findById(user.associatedAcademies[0].academy).select('isActive name');
        }
        if (academy && academy.isActive === false) {
          throw new Error('Not authorized, academy tenant is deactivated');
        }
      }

      return user;
    } catch (error) {
      console.error(error);
      if (
        error.message?.includes('account is disabled') ||
        error.message?.includes('academy tenant is deactivated')
      ) {
        throw error;
      }
      throw new Error('Not authorized, token failed');
    }
  }

  if (!token) {
    throw new Error('Not authorized, no token');
  }
};

export const requireAdmin = (user) => {
    if (user && (user.role === 'admin' || user.role === 'owner')) {
        return true;
    }
    throw new Error('Not authorized as an admin');
};
