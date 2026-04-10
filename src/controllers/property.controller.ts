import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import Property from '../models/Property.model';
import User from '../models/User.model';
import { AppError } from '../middleware/error.middleware';
import { cloudinary } from '../config/cloudinary';

/** Safely extract a single string param (handles Express v4/v5 typing). */
const param = (req: Request, key: string): string => String((req.params as Record<string, unknown>)[key] ?? '');

interface PropertyQueryParams {
  city?: string;
  state?: string;
  type?: string;
  listingType?: string;
  minPrice?: string;
  maxPrice?: string;
  bedrooms?: string;
  bathrooms?: string;
  furnishing?: string;
  amenities?: string;
  keyword?: string;
  sortBy?: string;
  page?: string;
  limit?: string;
}

// Create a new property listing
export const createProperty = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    const {
      title,
      description,
      type,
      listingType,
      price,
      priceType,
      area,
      bedrooms,
      bathrooms,
      floors,
      totalFloors,
      furnishing,
      facing,
      age,
      location,
      amenities,
    } = req.body as Record<string, unknown>;

    // Process uploaded images
    const uploadedFiles = req.files as (Express.Multer.File & { path?: string; filename?: string })[];
    const images = uploadedFiles
      ? uploadedFiles.map((file, index) => ({
          url: file.path || '',
          publicId: file.filename || '',
          isPrimary: index === 0,
        }))
      : [];

    // Parse location if sent as JSON string
    let parsedLocation = location;
    if (typeof location === 'string') {
      try {
        parsedLocation = JSON.parse(location);
      } catch {
        return next(new AppError('Invalid location format. Please provide valid JSON.', 400));
      }
    }

    // Parse area if sent as JSON string
    let parsedArea = area;
    if (typeof area === 'string') {
      try {
        parsedArea = JSON.parse(area);
      } catch {
        return next(new AppError('Invalid area format. Please provide valid JSON.', 400));
      }
    }

    // Parse amenities if sent as JSON string
    let parsedAmenities = amenities;
    if (typeof amenities === 'string') {
      try {
        parsedAmenities = JSON.parse(amenities);
      } catch {
        parsedAmenities = [];
      }
    }

    const property = await Property.create({
      title,
      description,
      type,
      listingType,
      price: Number(price),
      priceType: priceType || 'negotiable',
      area: parsedArea,
      bedrooms: Number(bedrooms) || 0,
      bathrooms: Number(bathrooms) || 0,
      floors: Number(floors) || 0,
      totalFloors: Number(totalFloors) || 0,
      furnishing: furnishing || 'unfurnished',
      facing: facing || 'north',
      age: Number(age) || 0,
      location: parsedLocation,
      images,
      amenities: parsedAmenities || [],
      owner: req.user._id,
      postedAt: new Date(),
    });

    await property.populate('owner', 'name email phone avatar');

    res.status(201).json({
      status: 'success',
      message: 'Property listing created successfully. It will be reviewed by our team.',
      data: { property },
    });
  } catch (error) {
    next(error);
  }
};

// Get all properties (public) with search, filter, pagination
export const getAllProperties = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const {
      city,
      state,
      type,
      listingType,
      minPrice,
      maxPrice,
      bedrooms,
      bathrooms,
      furnishing,
      amenities,
      keyword,
      sortBy,
      page = '1',
      limit = '12',
    } = req.query as PropertyQueryParams;

    // Build filter object
    const filter: Record<string, unknown> = { status: 'approved' };

    if (city) {
      filter['location.city'] = { $regex: new RegExp(city, 'i') };
    }
    if (state) {
      filter['location.state'] = { $regex: new RegExp(state, 'i') };
    }
    if (type) {
      filter['type'] = type;
    }
    if (listingType) {
      filter['listingType'] = listingType;
    }
    if (minPrice || maxPrice) {
      const priceFilter: Record<string, number> = {};
      if (minPrice) priceFilter.$gte = Number(minPrice);
      if (maxPrice) priceFilter.$lte = Number(maxPrice);
      filter['price'] = priceFilter;
    }
    if (bedrooms) {
      filter['bedrooms'] = { $gte: Number(bedrooms) };
    }
    if (bathrooms) {
      filter['bathrooms'] = { $gte: Number(bathrooms) };
    }
    if (furnishing) {
      filter['furnishing'] = furnishing;
    }
    if (amenities) {
      const amenitiesList = amenities.split(',').map((a) => a.trim());
      filter['amenities'] = { $all: amenitiesList };
    }
    if (keyword) {
      filter['$text'] = { $search: keyword };
    }

    // Build sort object
    let sortObject: Record<string, 1 | -1 | { $meta: 'textScore' }> = { createdAt: -1 };
    if (sortBy === 'price_asc') sortObject = { price: 1 };
    else if (sortBy === 'price_desc') sortObject = { price: -1 };
    else if (sortBy === 'newest') sortObject = { createdAt: -1 };
    else if (sortBy === 'oldest') sortObject = { createdAt: 1 };
    else if (sortBy === 'most_viewed') sortObject = { views: -1 };
    else if (keyword) sortObject = { score: { $meta: 'textScore' }, createdAt: -1 };

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10)));
    const skip = (pageNum - 1) * limitNum;

    const [properties, total] = await Promise.all([
      Property.find(filter)
        .populate('owner', 'name email phone avatar')
        .sort(sortObject)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Property.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limitNum);

    res.status(200).json({
      status: 'success',
      results: properties.length,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages,
        hasNextPage: pageNum < totalPages,
        hasPrevPage: pageNum > 1,
      },
      data: { properties },
    });
  } catch (error) {
    next(error);
  }
};

// Get single property by slug (public)
export const getProperty = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const slug = param(req, 'slug');

    const property = await Property.findOne({ slug })
      .populate('owner', 'name email phone avatar role')
      .populate('approvedBy', 'name email');

    if (!property) {
      return next(new AppError('Property not found.', 404));
    }

    // Only show approved properties to the public (unless owner or admin)
    const isOwner = req.user && property.owner._id.toString() === req.user._id.toString();
    const isAdmin = req.user && req.user.role === 'admin';

    if (property.status !== 'approved' && !isOwner && !isAdmin) {
      return next(new AppError('Property not found.', 404));
    }

    // Increment views
    await Property.findByIdAndUpdate(property._id, { $inc: { views: 1 } });

    res.status(200).json({
      status: 'success',
      data: { property },
    });
  } catch (error) {
    next(error);
  }
};

// Update property
export const updateProperty = async (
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
      return next(new AppError('Invalid property ID.', 400));
    }

    const property = await Property.findById(id);
    if (!property) {
      return next(new AppError('Property not found.', 404));
    }

    const isOwner = property.owner.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return next(new AppError('You do not have permission to update this property.', 403));
    }

    const allowedUpdates = [
      'title', 'description', 'type', 'listingType', 'price', 'priceType',
      'area', 'bedrooms', 'bathrooms', 'floors', 'totalFloors', 'furnishing',
      'facing', 'age', 'location', 'amenities', 'isFeatured',
    ];

    const updateData: Record<string, unknown> = {};
    for (const key of allowedUpdates) {
      if ((req.body as Record<string, unknown>)[key] !== undefined) {
        updateData[key] = (req.body as Record<string, unknown>)[key];
      }
    }

    // Handle image updates — keepImages[] is a JSON array of publicIds to retain
    const keepImagesRaw = (req.body as Record<string, unknown>).keepImages;
    const keepIds: string[] | null = keepImagesRaw
      ? JSON.parse(keepImagesRaw as string)
      : null;
    const existingImages = keepIds
      ? property.images.filter((img) => keepIds.includes(img.publicId))
      : property.images;

    const uploadedFiles = req.files as (Express.Multer.File & { path?: string; filename?: string })[];
    if (uploadedFiles && uploadedFiles.length > 0) {
      const newImages = uploadedFiles.map((file, index) => ({
        url: file.path || '',
        publicId: file.filename || '',
        isPrimary: index === 0 && existingImages.length === 0,
      }));
      updateData.images = [...existingImages, ...newImages].slice(0, 10);
    } else if (keepIds) {
      updateData.images = existingImages;
    }

    // Re-set status to pending if non-admin makes significant changes
    if (!isAdmin && (updateData['price'] || updateData['location'] || updateData['type'])) {
      updateData.status = 'pending';
    }

    const updatedProperty = await Property.findByIdAndUpdate(
      id,
      { $set: updateData },
      { new: true, runValidators: true }
    ).populate('owner', 'name email phone avatar');

    res.status(200).json({
      status: 'success',
      message: 'Property updated successfully.',
      data: { property: updatedProperty },
    });
  } catch (error) {
    next(error);
  }
};

// Delete property
export const deleteProperty = async (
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
      return next(new AppError('Invalid property ID.', 400));
    }

    const property = await Property.findById(id);
    if (!property) {
      return next(new AppError('Property not found.', 404));
    }

    const isOwner = property.owner.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return next(new AppError('You do not have permission to delete this property.', 403));
    }

    // Delete images from Cloudinary
    for (const image of property.images) {
      if (image.publicId) {
        try {
          await cloudinary.uploader.destroy(image.publicId);
        } catch {
          console.warn(`Failed to delete image ${image.publicId} from Cloudinary`);
        }
      }
    }

    await Property.findByIdAndDelete(id);

    // Remove from saved properties for all users
    await User.updateMany(
      { savedProperties: id },
      { $pull: { savedProperties: id } }
    );

    res.status(200).json({
      status: 'success',
      message: 'Property deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

// Approve property (admin only)
export const approveProperty = async (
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
      return next(new AppError('Invalid property ID.', 400));
    }

    const property = await Property.findByIdAndUpdate(
      id,
      {
        $set: {
          status: 'approved',
          approvedBy: req.user._id,
          approvedAt: new Date(),
          rejectionReason: '',
        },
      },
      { new: true, runValidators: true }
    ).populate('owner', 'name email phone');

    if (!property) {
      return next(new AppError('Property not found.', 404));
    }

    res.status(200).json({
      status: 'success',
      message: 'Property approved successfully.',
      data: { property },
    });
  } catch (error) {
    next(error);
  }
};

// Reject property (admin only)
export const rejectProperty = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    const id = param(req, 'id');
    const { rejectionReason } = req.body as { rejectionReason?: string };

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid property ID.', 400));
    }

    if (!rejectionReason || rejectionReason.trim().length < 5) {
      return next(new AppError('Please provide a rejection reason (at least 5 characters).', 400));
    }

    const property = await Property.findByIdAndUpdate(
      id,
      {
        $set: {
          status: 'rejected',
          rejectionReason: rejectionReason.trim(),
          approvedBy: null,
          approvedAt: null,
        },
      },
      { new: true, runValidators: true }
    ).populate('owner', 'name email phone');

    if (!property) {
      return next(new AppError('Property not found.', 404));
    }

    res.status(200).json({
      status: 'success',
      message: 'Property rejected.',
      data: { property },
    });
  } catch (error) {
    next(error);
  }
};

// Get logged-in user's properties
export const getUserProperties = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    const page = Math.max(1, parseInt((req.query['page'] as string) || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query['limit'] as string) || '10', 10)));
    const skip = (page - 1) * limit;
    const status = req.query['status'] as string | undefined;

    const filter: Record<string, unknown> = { owner: req.user._id };
    if (status) {
      filter.status = status;
    }

    const [properties, total] = await Promise.all([
      Property.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Property.countDocuments(filter),
    ]);

    res.status(200).json({
      status: 'success',
      results: properties.length,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      data: { properties },
    });
  } catch (error) {
    next(error);
  }
};

// Toggle save/unsave property
export const saveProperty = async (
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
      return next(new AppError('Invalid property ID.', 400));
    }

    const property = await Property.findById(id);
    if (!property) {
      return next(new AppError('Property not found.', 404));
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return next(new AppError('User not found.', 404));
    }

    const propertyObjectId = new mongoose.Types.ObjectId(id);
    const isSaved = user.savedProperties.some(
      (savedId) => savedId.toString() === id
    );

    if (isSaved) {
      await User.findByIdAndUpdate(req.user._id, {
        $pull: { savedProperties: propertyObjectId },
      });
      res.status(200).json({
        status: 'success',
        message: 'Property removed from saved listings.',
        data: { saved: false },
      });
    } else {
      await User.findByIdAndUpdate(req.user._id, {
        $addToSet: { savedProperties: propertyObjectId },
      });
      res.status(200).json({
        status: 'success',
        message: 'Property saved to your listings.',
        data: { saved: true },
      });
    }
  } catch (error) {
    next(error);
  }
};

// Get featured properties (public)
export const getFeaturedProperties = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const limit = Math.min(20, Math.max(1, parseInt((req.query['limit'] as string) || '8', 10)));

    const properties = await Property.find({ isFeatured: true, status: 'approved' })
      .populate('owner', 'name email phone avatar')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    res.status(200).json({
      status: 'success',
      results: properties.length,
      data: { properties },
    });
  } catch (error) {
    next(error);
  }
};

// Get similar properties (public)
export const getSimilarProperties = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = param(req, 'id');

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid property ID.', 400));
    }

    const property = await Property.findById(id);
    if (!property) {
      return next(new AppError('Property not found.', 404));
    }

    const similar = await Property.find({
      _id: { $ne: id },
      status: 'approved',
      'location.city': property.location.city,
      type: property.type,
    })
      .populate('owner', 'name email phone avatar')
      .sort({ createdAt: -1 })
      .limit(6)
      .lean();

    res.status(200).json({
      status: 'success',
      results: similar.length,
      data: { properties: similar },
    });
  } catch (error) {
    next(error);
  }
};

// Get pending properties (admin only)
export const getPendingProperties = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const page = Math.max(1, parseInt((req.query['page'] as string) || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query['limit'] as string) || '10', 10)));
    const skip = (page - 1) * limit;

    const [properties, total] = await Promise.all([
      Property.find({ status: 'pending' })
        .populate('owner', 'name email phone avatar role')
        .sort({ createdAt: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Property.countDocuments({ status: 'pending' }),
    ]);

    res.status(200).json({
      status: 'success',
      results: properties.length,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      data: { properties },
    });
  } catch (error) {
    next(error);
  }
};

// Get stats (admin only)
export const getStats = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const [statusStats, typeStats, cityStats, totalUsers, recentListings] = await Promise.all([
      Property.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Property.aggregate([
        { $group: { _id: '$type', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Property.aggregate([
        { $group: { _id: '$location.city', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      User.countDocuments({ isActive: true }),
      Property.find()
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('owner', 'name email')
        .select('title status type price location.city createdAt')
        .lean(),
    ]);

    const statusMap: Record<string, number> = {};
    for (const stat of statusStats) {
      statusMap[stat._id as string] = stat.count as number;
    }

    res.status(200).json({
      status: 'success',
      data: {
        stats: {
          byStatus: {
            total: Object.values(statusMap).reduce((a, b) => a + b, 0),
            pending: statusMap['pending'] || 0,
            approved: statusMap['approved'] || 0,
            rejected: statusMap['rejected'] || 0,
            sold: statusMap['sold'] || 0,
            rented: statusMap['rented'] || 0,
          },
          byType: typeStats,
          byCity: cityStats,
          totalActiveUsers: totalUsers,
          recentListings,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};
