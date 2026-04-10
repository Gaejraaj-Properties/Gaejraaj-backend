import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import User, { UserRole } from '../models/User.model';
import Property from '../models/Property.model';
import { AppError } from '../middleware/error.middleware';

/** Safely extract a single string from req.params (handles Express v4/v5 typing). */
const param = (req: Request, key: string): string => String((req.params as Record<string, unknown>)[key] ?? '');

// Get all users (admin only)
export const getAllUsers = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const page = Math.max(1, parseInt(req.query['page'] as string || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query['limit'] as string || '20', 10)));
    const skip = (page - 1) * limit;
    const search = req.query['search'] as string | undefined;
    const role = req.query['role'] as string | undefined;
    const isActive = req.query['isActive'] as string | undefined;

    const filter: Record<string, unknown> = {};

    if (search) {
      filter['$or'] = [
        { name: { $regex: new RegExp(search, 'i') } },
        { email: { $regex: new RegExp(search, 'i') } },
        { phone: { $regex: new RegExp(search, 'i') } },
      ];
    }

    if (role) {
      filter['role'] = role;
    }

    if (isActive !== undefined) {
      filter['isActive'] = isActive === 'true';
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('-password')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    res.status(200).json({
      status: 'success',
      results: users.length,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page < Math.ceil(total / limit),
        hasPrevPage: page > 1,
      },
      data: { users },
    });
  } catch (error) {
    next(error);
  }
};

// Get single user (admin only)
export const getUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = param(req, 'id');

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid user ID.', 400));
    }

    const user = await User.findById(id)
      .select('-password')
      .populate('savedProperties', 'title slug images price location status type');

    if (!user) {
      return next(new AppError('User not found.', 404));
    }

    const propertyCount = await Property.countDocuments({ owner: id });

    res.status(200).json({
      status: 'success',
      data: { user, propertyCount },
    });
  } catch (error) {
    next(error);
  }
};

// Update user role (admin only)
export const updateUserRole = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    const id = param(req, 'id');
    const { role } = req.body as { role?: string };

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid user ID.', 400));
    }

    const validRoles: UserRole[] = ['buyer', 'seller', 'agent', 'admin'];
    if (!role || !validRoles.includes(role as UserRole)) {
      return next(new AppError(`Invalid role. Must be one of: ${validRoles.join(', ')}.`, 400));
    }

    if (id === req.user._id.toString()) {
      return next(new AppError('You cannot change your own role.', 403));
    }

    const user = await User.findByIdAndUpdate(
      id,
      { $set: { role } },
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return next(new AppError('User not found.', 404));
    }

    res.status(200).json({
      status: 'success',
      message: `User role updated to '${role}' successfully.`,
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

// Deactivate / reactivate user (admin only)
export const deactivateUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    const id = param(req, 'id');

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid user ID.', 400));
    }

    if (id === req.user._id.toString()) {
      return next(new AppError('You cannot deactivate your own account.', 403));
    }

    const user = await User.findById(id);
    if (!user) {
      return next(new AppError('User not found.', 404));
    }

    const newActiveState = !user.isActive;

    const updatedUser = await User.findByIdAndUpdate(
      id,
      { $set: { isActive: newActiveState } },
      { new: true }
    ).select('-password');

    res.status(200).json({
      status: 'success',
      message: `User account ${newActiveState ? 'activated' : 'deactivated'} successfully.`,
      data: { user: updatedUser },
    });
  } catch (error) {
    next(error);
  }
};

// Get saved properties for logged-in user
export const getSavedProperties = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    const page = Math.max(1, parseInt(req.query['page'] as string || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt(req.query['limit'] as string || '12', 10)));
    const skip = (page - 1) * limit;

    const user = await User.findById(req.user._id).select('savedProperties');
    if (!user) {
      return next(new AppError('User not found.', 404));
    }

    const totalSaved = user.savedProperties.length;

    const userWithProperties = await User.findById(req.user._id)
      .select('savedProperties')
      .populate({
        path: 'savedProperties',
        match: { status: 'approved' },
        options: {
          sort: { createdAt: -1 },
          skip,
          limit,
        },
        populate: {
          path: 'owner',
          select: 'name email phone avatar',
        },
      });

    const savedProperties = userWithProperties?.savedProperties ?? [];

    res.status(200).json({
      status: 'success',
      results: savedProperties.length,
      pagination: {
        total: totalSaved,
        page,
        limit,
        totalPages: Math.ceil(totalSaved / limit),
      },
      data: { properties: savedProperties },
    });
  } catch (error) {
    next(error);
  }
};
