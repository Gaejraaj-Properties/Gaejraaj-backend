import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import Inquiry, { InquiryStatus } from '../models/Inquiry.model';
import Property from '../models/Property.model';
import { AppError } from '../middleware/error.middleware';
import { sendInquiryNotificationEmail } from '../utils/email';

/** Safely extract a single string param (handles Express v4/v5 typing). */
const param = (req: Request, key: string): string => String((req.params as Record<string, unknown>)[key] ?? '');

// Create a new inquiry (optionalAuth - anyone can inquire)
export const createInquiry = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { propertyId, senderName, senderEmail, senderPhone, message } = req.body as {
      propertyId?: string;
      senderName?: string;
      senderEmail?: string;
      senderPhone?: string;
      message?: string;
    };

    if (propertyId && !mongoose.Types.ObjectId.isValid(propertyId)) {
      return next(new AppError('Invalid property ID.', 400));
    }

    if (!senderName || senderName.trim().length < 2) {
      return next(new AppError('Sender name must be at least 2 characters.', 400));
    }

    if (!senderEmail || !/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/.test(senderEmail)) {
      return next(new AppError('Please provide a valid email address.', 400));
    }

    if (!senderPhone || !/^[+]?[\d\s\-()]{7,15}$/.test(senderPhone)) {
      return next(new AppError('Please provide a valid phone number.', 400));
    }

    if (!message || message.trim().length < 10) {
      return next(new AppError('Message must be at least 10 characters.', 400));
    }

    if (propertyId) {
      const property = await Property.findOne({ _id: propertyId, status: 'approved' });
      if (!property) {
        return next(new AppError('Property not found or not available.', 404));
      }
    }

    const inquiry = await Inquiry.create({
      property: propertyId ?? null,
      sender: req.user?._id ?? null,
      senderName: senderName.trim(),
      senderEmail: senderEmail.toLowerCase().trim(),
      senderPhone: senderPhone.trim(),
      message: message.trim(),
    });

    if (propertyId) {
      await inquiry.populate('property', 'title slug location.city price');

      // Fire-and-forget email notification to property owner
      Property.findById(propertyId)
        .populate<{ owner: { name: string; email: string } }>('owner', 'name email')
        .then((prop) => {
          if (!prop || typeof prop.owner !== 'object') return;
          sendInquiryNotificationEmail(
            prop.owner.email,
            prop.owner.name,
            prop.title,
            prop.slug,
            senderName!.trim(),
            senderEmail!.toLowerCase().trim(),
            senderPhone!.trim(),
            message!.trim()
          ).catch(() => {}); // never block the response
        })
        .catch(() => {});
    }

    res.status(201).json({
      status: 'success',
      message: 'Your inquiry has been sent successfully. The owner will contact you soon.',
      data: { inquiry },
    });
  } catch (error) {
    next(error);
  }
};

// Get inquiries for a specific property (property owner or admin)
export const getPropertyInquiries = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    const propertyId = param(req, 'propertyId');

    if (!mongoose.Types.ObjectId.isValid(propertyId)) {
      return next(new AppError('Invalid property ID.', 400));
    }

    const property = await Property.findById(propertyId);
    if (!property) {
      return next(new AppError('Property not found.', 404));
    }

    const isOwner = property.owner.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return next(new AppError('You do not have permission to view these inquiries.', 403));
    }

    const page = Math.max(1, parseInt(req.query['page'] as string || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt(req.query['limit'] as string || '20', 10)));
    const skip = (page - 1) * limit;
    const status = req.query['status'] as InquiryStatus | undefined;

    const filter: Record<string, unknown> = { property: propertyId };
    if (status) {
      filter['status'] = status;
    }

    const [inquiries, total] = await Promise.all([
      Inquiry.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('sender', 'name email phone avatar')
        .lean(),
      Inquiry.countDocuments(filter),
    ]);

    res.status(200).json({
      status: 'success',
      results: inquiries.length,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      data: { inquiries },
    });
  } catch (error) {
    next(error);
  }
};

// Get all inquiries (admin only)
export const getAllInquiries = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const page = Math.max(1, parseInt(req.query['page'] as string || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query['limit'] as string || '20', 10)));
    const skip = (page - 1) * limit;
    const status = req.query['status'] as InquiryStatus | undefined;
    const search = req.query['search'] as string | undefined;

    const filter: Record<string, unknown> = {};

    if (status) {
      filter['status'] = status;
    }

    if (search) {
      filter['$or'] = [
        { senderName: { $regex: new RegExp(search, 'i') } },
        { senderEmail: { $regex: new RegExp(search, 'i') } },
        { senderPhone: { $regex: new RegExp(search, 'i') } },
        { message: { $regex: new RegExp(search, 'i') } },
      ];
    }

    const [inquiries, total] = await Promise.all([
      Inquiry.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('property', 'title slug location price status')
        .populate('sender', 'name email phone avatar')
        .lean(),
      Inquiry.countDocuments(filter),
    ]);

    const statusCounts = await Inquiry.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    const statusMap: Record<string, number> = {};
    for (const s of statusCounts) {
      statusMap[s._id as string] = s.count as number;
    }

    res.status(200).json({
      status: 'success',
      results: inquiries.length,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page < Math.ceil(total / limit),
        hasPrevPage: page > 1,
      },
      counts: {
        new: statusMap['new'] || 0,
        read: statusMap['read'] || 0,
        replied: statusMap['replied'] || 0,
        closed: statusMap['closed'] || 0,
      },
      data: { inquiries },
    });
  } catch (error) {
    next(error);
  }
};

// Update inquiry status (admin or property owner)
export const updateInquiryStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    const id = param(req, 'id');
    const { status } = req.body as { status?: string };

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid inquiry ID.', 400));
    }

    const validStatuses: InquiryStatus[] = ['new', 'read', 'replied', 'closed'];
    if (!status || !validStatuses.includes(status as InquiryStatus)) {
      return next(new AppError(`Invalid status. Must be one of: ${validStatuses.join(', ')}.`, 400));
    }

    const inquiry = await Inquiry.findById(id).populate('property', 'owner');
    if (!inquiry) {
      return next(new AppError('Inquiry not found.', 404));
    }

    const isAdmin = req.user.role === 'admin';
    const property = inquiry.property as unknown as { owner: mongoose.Types.ObjectId };
    const isPropertyOwner =
      property?.owner != null &&
      property.owner.toString() === req.user._id.toString();

    if (!isAdmin && !isPropertyOwner) {
      return next(new AppError('You do not have permission to update this inquiry.', 403));
    }

    const updatedInquiry = await Inquiry.findByIdAndUpdate(
      id,
      { $set: { status } },
      { new: true, runValidators: true }
    )
      .populate('property', 'title slug location price status')
      .populate('sender', 'name email phone avatar');

    res.status(200).json({
      status: 'success',
      message: `Inquiry status updated to '${status}'.`,
      data: { inquiry: updatedInquiry },
    });
  } catch (error) {
    next(error);
  }
};
