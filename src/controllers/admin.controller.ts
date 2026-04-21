import { Request, Response, NextFunction } from 'express';
import Property from '../models/Property.model';
import User from '../models/User.model';
import Inquiry from '../models/Inquiry.model';
import LandRecord from '../models/LandRecord.model';
import { sendApprovalEmail, sendRejectionEmail } from '../utils/email';
import { cloudinary } from '../config/cloudinary';

// ── Dashboard Stats ──────────────────────────────────────────────────────────
export const getStats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const [
      totalProperties,
      pendingProperties,
      approvedProperties,
      totalUsers,
      totalInquiries,
      viewsAgg,
      cityDistribution,
      typeDistribution,
      listingDistribution,
    ] = await Promise.all([
      Property.countDocuments(),
      Property.countDocuments({ status: 'pending' }),
      Property.countDocuments({ status: 'approved' }),
      User.countDocuments(),
      Inquiry.countDocuments(),
      Property.aggregate([{ $group: { _id: null, total: { $sum: '$views' } } }]),
      Property.aggregate([
        { $group: { _id: '$location.city', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 8 },
        { $project: { _id: 0, city: '$_id', count: 1 } },
      ]),
      Property.aggregate([
        { $group: { _id: '$type', value: { $sum: 1 } } },
        { $sort: { value: -1 } },
        { $project: { _id: 0, name: '$_id', value: 1 } },
      ]),
      Property.aggregate([
        { $group: { _id: '$listingType', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $project: { _id: 0, name: '$_id', count: 1 } },
      ]),
    ]);

    res.status(200).json({
      status: 'success',
      data: {
        totalProperties,
        pendingProperties,
        approvedProperties,
        totalUsers,
        totalInquiries,
        totalViews: viewsAgg[0]?.total || 0,
        cityDistribution,
        typeDistribution,
        listingDistribution,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ── Recent Properties (for dashboard table) ──────────────────────────────────
export const getRecentProperties = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const properties = await Property.find()
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('owner', 'name email')
      .lean();

    res.status(200).json({ status: 'success', data: { properties } });
  } catch (error) {
    next(error);
  }
};

// ── All Properties (paginated + filtered) ────────────────────────────────────
export const getAllProperties = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 15);
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.listingType) filter.listingType = req.query.listingType;
    if (req.query.search) {
      filter.$text = { $search: req.query.search as string };
    }

    const [properties, total] = await Promise.all([
      Property.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('owner', 'name email')
        .lean(),
      Property.countDocuments(filter),
    ]);

    res.status(200).json({ status: 'success', data: { properties, total, page, limit } });
  } catch (error) {
    next(error);
  }
};

// ── Approve Property ─────────────────────────────────────────────────────────
export const approveProperty = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const property = await Property.findByIdAndUpdate(
      req.params.id,
      { status: 'approved', approvedBy: req.user!._id, approvedAt: new Date(), rejectionReason: '' },
      { new: true }
    ).populate('owner', 'name email');
    if (!property) { res.status(404).json({ status: 'error', message: 'Property not found' }); return; }

    // Send approval email (fire-and-forget — don't block the response)
    const owner = property.owner as unknown as { name: string; email: string };
    if (owner?.email) {
      sendApprovalEmail(owner.email, owner.name, property.title, property.slug).catch(() => {});
    }

    res.status(200).json({ status: 'success', data: { property } });
  } catch (error) {
    next(error);
  }
};

// ── Reject Property ──────────────────────────────────────────────────────────
export const rejectProperty = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const reason = req.body.reason || '';
    const property = await Property.findByIdAndUpdate(
      req.params.id,
      { status: 'rejected', rejectionReason: reason },
      { new: true }
    ).populate('owner', 'name email');
    if (!property) { res.status(404).json({ status: 'error', message: 'Property not found' }); return; }

    // Send rejection email (fire-and-forget)
    const owner = property.owner as unknown as { name: string; email: string };
    if (owner?.email) {
      sendRejectionEmail(owner.email, owner.name, property.title, reason).catch(() => {});
    }

    res.status(200).json({ status: 'success', data: { property } });
  } catch (error) {
    next(error);
  }
};

// ── Toggle Featured ──────────────────────────────────────────────────────────
export const featureProperty = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const property = await Property.findByIdAndUpdate(
      req.params.id,
      { isFeatured: req.body.isFeatured },
      { new: true }
    );
    if (!property) { res.status(404).json({ status: 'error', message: 'Property not found' }); return; }
    res.status(200).json({ status: 'success', data: { property } });
  } catch (error) {
    next(error);
  }
};

// ── Delete Property ──────────────────────────────────────────────────────────
export const deleteProperty = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const property = await Property.findByIdAndDelete(req.params.id);
    if (!property) { res.status(404).json({ status: 'error', message: 'Property not found' }); return; }
    res.status(200).json({ status: 'success', message: 'Property deleted' });
  } catch (error) {
    next(error);
  }
};

// ── All Users ────────────────────────────────────────────────────────────────
export const getAllUsers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 15);
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (req.query.role) filter.role = req.query.role;
    if (req.query.search) {
      const re = new RegExp(req.query.search as string, 'i');
      filter.$or = [{ name: re }, { email: re }];
    }

    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(filter),
    ]);

    res.status(200).json({ status: 'success', data: { users, total, page, limit } });
  } catch (error) {
    next(error);
  }
};

// ── Change User Role ─────────────────────────────────────────────────────────
export const changeUserRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['buyer', 'seller', 'agent', 'admin'];
    if (!allowed.includes(req.body.role)) {
      res.status(400).json({ status: 'error', message: 'Invalid role' }); return;
    }
    const user = await User.findByIdAndUpdate(req.params.id, { role: req.body.role }, { new: true }).lean();
    if (!user) { res.status(404).json({ status: 'error', message: 'User not found' }); return; }
    res.status(200).json({ status: 'success', data: { user } });
  } catch (error) {
    next(error);
  }
};

// ── Toggle User Active Status ─────────────────────────────────────────────────
export const toggleUserStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: req.body.isActive },
      { new: true }
    ).lean();
    if (!user) { res.status(404).json({ status: 'error', message: 'User not found' }); return; }
    res.status(200).json({ status: 'success', data: { user } });
  } catch (error) {
    next(error);
  }
};

// ── All Inquiries ─────────────────────────────────────────────────────────────
export const getAllInquiries = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 15);
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.search) {
      const re = new RegExp(req.query.search as string, 'i');
      filter.$or = [{ senderName: re }, { senderEmail: re }];
    }

    const [inquiries, total] = await Promise.all([
      Inquiry.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('property', 'title slug location')
        .lean(),
      Inquiry.countDocuments(filter),
    ]);

    // Normalize field names for frontend (senderName → name etc.)
    const normalized = inquiries.map((inq) => ({
      ...inq,
      name: (inq as any).senderName,
      email: (inq as any).senderEmail,
      phone: (inq as any).senderPhone,
    }));

    res.status(200).json({ status: 'success', data: { inquiries: normalized, total, page, limit } });
  } catch (error) {
    next(error);
  }
};

// ── Update Inquiry Status ────────────────────────────────────────────────────
export const updateInquiryStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['new', 'read', 'replied', 'closed'];
    if (!allowed.includes(req.body.status)) {
      res.status(400).json({ status: 'error', message: 'Invalid status' }); return;
    }
    const inquiry = await Inquiry.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status },
      { new: true }
    ).lean();
    if (!inquiry) { res.status(404).json({ status: 'error', message: 'Inquiry not found' }); return; }
    res.status(200).json({ status: 'success', data: { inquiry } });
  } catch (error) {
    next(error);
  }
};

// ── Bulk Property Actions ────────────────────────────────────────────────────
export const bulkActionProperties = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { ids, action, reason } = req.body as { ids: string[]; action: string; reason?: string };

    if (!Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({ status: 'error', message: 'ids must be a non-empty array' }); return;
    }
    if (!['approve', 'reject', 'delete'].includes(action)) {
      res.status(400).json({ status: 'error', message: 'Invalid action' }); return;
    }

    if (action === 'delete') {
      await Property.deleteMany({ _id: { $in: ids } });
    } else if (action === 'approve') {
      await Property.updateMany(
        { _id: { $in: ids } },
        { status: 'approved', approvedBy: req.user!._id, approvedAt: new Date(), rejectionReason: '' }
      );
    } else if (action === 'reject') {
      await Property.updateMany(
        { _id: { $in: ids } },
        { status: 'rejected', rejectionReason: reason || '' }
      );
    }

    res.status(200).json({ status: 'success', message: `${ids.length} properties ${action}d` });
  } catch (error) {
    next(error);
  }
};

// ── Get Property Images ──────────────────────────────────────────────────────
export const getPropertyImages = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const property = await Property.findById(req.params.id).select('images title').lean();
    if (!property) { res.status(404).json({ status: 'error', message: 'Property not found' }); return; }
    res.status(200).json({ status: 'success', data: { images: property.images, title: property.title } });
  } catch (error) {
    next(error);
  }
};

// ── Delete Property Image ────────────────────────────────────────────────────
export const deletePropertyImage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { publicId } = req.body as { publicId: string };
    if (!publicId) { res.status(400).json({ status: 'error', message: 'publicId is required' }); return; }

    const property = await Property.findById(req.params.id);
    if (!property) { res.status(404).json({ status: 'error', message: 'Property not found' }); return; }

    // Delete from Cloudinary
    await cloudinary.uploader.destroy(publicId).catch(() => {});

    // Remove from images array
    property.images = property.images.filter((img) => img.publicId !== publicId);

    // If no primary remains, promote first image
    if (property.images.length > 0 && !property.images.some((img) => img.isPrimary)) {
      property.images[0].isPrimary = true;
    }

    await property.save();
    res.status(200).json({ status: 'success', data: { images: property.images } });
  } catch (error) {
    next(error);
  }
};

// ── Set Primary Image ────────────────────────────────────────────────────────
export const setPrimaryImage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { publicId } = req.body as { publicId: string };
    if (!publicId) { res.status(400).json({ status: 'error', message: 'publicId is required' }); return; }

    const property = await Property.findById(req.params.id);
    if (!property) { res.status(404).json({ status: 'error', message: 'Property not found' }); return; }

    property.images = property.images.map((img) => ({
      url: img.url,
      publicId: img.publicId,
      isPrimary: img.publicId === publicId,
    }));

    await property.save();
    res.status(200).json({ status: 'success', data: { images: property.images } });
  } catch (error) {
    next(error);
  }
};

// ── Land Records ─────────────────────────────────────────────────────────────
export const getLandRecords = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 15);
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.verificationStatus = req.query.status;

    const [records, total] = await Promise.all([
      LandRecord.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('property', 'title slug status location')
        .populate('verifiedBy', 'name')
        .lean(),
      LandRecord.countDocuments(filter),
    ]);

    res.status(200).json({ status: 'success', data: { records, total, page, limit } });
  } catch (error) {
    next(error);
  }
};

export const createLandRecord = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const record = await LandRecord.create({ ...req.body, property: req.body.propertyId });
    await record.populate('property', 'title slug status location');
    res.status(201).json({ status: 'success', data: { record } });
  } catch (error) {
    next(error);
  }
};

export const updateLandRecord = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const update: Record<string, unknown> = { ...req.body };
    if (req.body.verificationStatus === 'verified') {
      update.verifiedBy = req.user!._id;
      update.verifiedAt = new Date();
    }
    const record = await LandRecord.findByIdAndUpdate(req.params.id, update, { new: true })
      .populate('property', 'title slug status location')
      .populate('verifiedBy', 'name')
      .lean();
    if (!record) { res.status(404).json({ status: 'error', message: 'Land record not found' }); return; }
    res.status(200).json({ status: 'success', data: { record } });
  } catch (error) {
    next(error);
  }
};

export const deleteLandRecord = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const record = await LandRecord.findByIdAndDelete(req.params.id);
    if (!record) { res.status(404).json({ status: 'error', message: 'Land record not found' }); return; }
    res.status(200).json({ status: 'success', message: 'Land record deleted' });
  } catch (error) {
    next(error);
  }
};
