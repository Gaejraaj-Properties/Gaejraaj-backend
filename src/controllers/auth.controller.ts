import { Request, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import User, { IUser } from '../models/User.model';
import { AppError } from '../middleware/error.middleware';
import { cloudinary } from '../config/cloudinary';

// Helper to send user response with token
const sendTokenResponse = (user: IUser, statusCode: number, res: Response): void => {
  const token = user.generateAuthToken();

  const userResponse = {
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatar: user.avatar,
    role: user.role,
    isVerified: user.isVerified,
    isActive: user.isActive,
    savedProperties: user.savedProperties,
    createdAt: user.createdAt,
  };

  res.status(statusCode).json({
    status: 'success',
    token,
    data: {
      user: userResponse,
    },
  });
};

// Validation rules
export const registerValidation = [
  body('name')
    .trim()
    .notEmpty().withMessage('Name is required')
    .isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters'),
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email')
    .normalizeEmail(),
  body('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('phone')
    .optional()
    .trim()
    .matches(/^[+]?[\d\s\-()]{7,15}$/).withMessage('Please provide a valid phone number'),
  body('role')
    .optional()
    .isIn(['buyer', 'seller', 'agent']).withMessage('Role must be buyer, seller, or agent'),
];

export const loginValidation = [
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email'),
  body('password')
    .notEmpty().withMessage('Password is required'),
];

// Register new user
export const register = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      const errorMessages = errors.array().map((e) => e.msg).join(', ');
      return next(new AppError(errorMessages, 400));
    }

    const { name, email, password, phone, role } = req.body as {
      name: string;
      email: string;
      password: string;
      phone?: string;
      role?: string;
    };

    // Check if email already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return next(new AppError('An account with this email already exists.', 409));
    }

    // Prevent registering as admin
    const allowedRoles = ['buyer', 'seller', 'agent'];
    const userRole = role && allowedRoles.includes(role) ? role : 'buyer';

    const user = await User.create({
      name,
      email,
      password,
      phone: phone || '',
      role: userRole,
    });

    sendTokenResponse(user, 201, res);
  } catch (error) {
    next(error);
  }
};

// Login user
export const login = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      const errorMessages = errors.array().map((e) => e.msg).join(', ');
      return next(new AppError(errorMessages, 400));
    }

    const { email, password } = req.body as { email: string; password: string };

    // Find user with password
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user) {
      return next(new AppError('Invalid email or password.', 401));
    }

    // Check if account is active
    if (!user.isActive) {
      return next(new AppError('Your account has been deactivated. Please contact support.', 401));
    }

    // Check password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return next(new AppError('Invalid email or password.', 401));
    }

    sendTokenResponse(user, 200, res);
  } catch (error) {
    next(error);
  }
};

// Get current user
export const getMe = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      return next(new AppError('Not authenticated.', 401));
    }

    const user = await User.findById(req.user._id).populate('savedProperties', 'title slug images price location status');

    if (!user) {
      return next(new AppError('User not found.', 404));
    }

    res.status(200).json({
      status: 'success',
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

// Update password
export const updatePassword = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      return next(new AppError('Not authenticated.', 401));
    }

    const { currentPassword, newPassword } = req.body as {
      currentPassword: string;
      newPassword: string;
    };

    if (!currentPassword || !newPassword) {
      return next(new AppError('Please provide current password and new password.', 400));
    }

    if (newPassword.length < 6) {
      return next(new AppError('New password must be at least 6 characters.', 400));
    }

    if (currentPassword === newPassword) {
      return next(new AppError('New password must be different from current password.', 400));
    }

    // Get user with password
    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return next(new AppError('User not found.', 404));
    }

    // Check current password
    const isCurrentPasswordValid = await user.comparePassword(currentPassword);
    if (!isCurrentPasswordValid) {
      return next(new AppError('Current password is incorrect.', 401));
    }

    // Update password
    user.password = newPassword;
    await user.save();

    sendTokenResponse(user, 200, res);
  } catch (error) {
    next(error);
  }
};

// Google OAuth sign-in / sign-up
export const googleAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { accessToken } = req.body as { accessToken: string };
    if (!accessToken) return next(new AppError('Google access token is required.', 400));

    // Fetch user info from Google
    const googleRes = await fetch(
      `https://www.googleapis.com/oauth2/v3/userinfo?access_token=${accessToken}`
    );
    if (!googleRes.ok) return next(new AppError('Failed to verify Google token.', 401));

    const { sub: googleId, email, name, picture } = (await googleRes.json()) as {
      sub: string; email: string; name: string; picture: string;
    };

    if (!email) return next(new AppError('Could not retrieve email from Google.', 401));

    // Find existing user by googleId or email
    let user = await User.findOne({ $or: [{ googleId }, { email: email.toLowerCase() }] });

    if (user) {
      // Link Google account if signing in via email for the first time
      if (!user.googleId) {
        user.googleId = googleId;
        if (!user.avatar && picture) user.avatar = picture;
        await user.save();
      }
    } else {
      // Create new user
      user = await User.create({
        name: name || email.split('@')[0],
        email: email.toLowerCase(),
        googleId,
        avatar: picture || '',
        isVerified: true,
        role: 'buyer',
      });
    }

    if (!user.isActive) {
      return next(new AppError('Your account has been deactivated. Please contact support.', 401));
    }

    sendTokenResponse(user, 200, res);
  } catch (error) {
    next(error);
  }
};

// Update profile
export const updateProfile = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      return next(new AppError('Not authenticated.', 401));
    }

    const { name, phone } = req.body as { name?: string; phone?: string };

    const updateData: Partial<{ name: string; phone: string; avatar: string }> = {};

    if (name) {
      if (name.trim().length < 2 || name.trim().length > 100) {
        return next(new AppError('Name must be between 2 and 100 characters.', 400));
      }
      updateData.name = name.trim();
    }

    if (phone !== undefined) {
      if (phone && !/^[+]?[\d\s\-()]{7,15}$/.test(phone)) {
        return next(new AppError('Please provide a valid phone number.', 400));
      }
      updateData.phone = phone;
    }

    // Handle avatar upload
    if (req.file) {
      const uploadedFile = req.file as Express.Multer.File & { path?: string; filename?: string };

      // Delete old avatar from cloudinary if exists
      if (req.user.avatar) {
        try {
          // Extract public ID from URL
          const urlParts = req.user.avatar.split('/');
          const publicIdWithExt = urlParts.slice(-2).join('/');
          const publicId = publicIdWithExt.split('.')[0];
          if (publicId && publicId.includes('gaejraaj-properties')) {
            await cloudinary.uploader.destroy(publicId);
          }
        } catch {
          // Don't fail if old avatar deletion fails
          console.warn('Failed to delete old avatar from Cloudinary');
        }
      }

      updateData.avatar = uploadedFile.path || '';
    }

    if (Object.keys(updateData).length === 0) {
      return next(new AppError('No update data provided.', 400));
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!updatedUser) {
      return next(new AppError('User not found.', 404));
    }

    res.status(200).json({
      status: 'success',
      data: { user: updatedUser },
    });
  } catch (error) {
    next(error);
  }
};
