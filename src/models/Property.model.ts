import mongoose, { Document, Schema, Types } from 'mongoose';
import slugify from 'slugify';

export type PropertyType =
  | 'apartment'
  | 'house'
  | 'villa'
  | 'plot'
  | 'commercial'
  | 'farmhouse'
  | 'pg'
  | 'studio';

export type ListingType = 'sale' | 'rent' | 'lease';
export type PropertyStatus = 'pending' | 'approved' | 'rejected' | 'sold' | 'rented';
export type AreaUnit = 'sqft' | 'sqm' | 'sqyard';
export type FurnishingType = 'unfurnished' | 'semi-furnished' | 'fully-furnished';
export type FacingDirection =
  | 'north'
  | 'south'
  | 'east'
  | 'west'
  | 'north-east'
  | 'north-west'
  | 'south-east'
  | 'south-west';

export interface IPropertyImage {
  url: string;
  publicId: string;
  isPrimary: boolean;
}

export interface IPropertyLocation {
  address: string;
  city: string;
  state: string;
  pincode: string;
  landmark: string;
  coordinates: {
    lat: number;
    lng: number;
  };
}

export interface IProperty extends Document {
  _id: Types.ObjectId;
  title: string;
  slug: string;
  description: string;
  type: PropertyType;
  listingType: ListingType;
  status: PropertyStatus;
  price: number;
  priceType: 'fixed' | 'negotiable';
  area: {
    value: number;
    unit: AreaUnit;
  };
  bedrooms: number;
  bathrooms: number;
  floors: number;
  totalFloors: number;
  furnishing: FurnishingType;
  facing: FacingDirection;
  age: number;
  location: IPropertyLocation;
  images: IPropertyImage[];
  amenities: string[];
  owner: Types.ObjectId;
  approvedBy: Types.ObjectId | null;
  approvedAt: Date | null;
  rejectionReason: string;
  views: number;
  isFeatured: boolean;
  postedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const propertyImageSchema = new Schema<IPropertyImage>(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
    isPrimary: { type: Boolean, default: false },
  },
  { _id: false }
);

const coordinatesSchema = new Schema(
  {
    lat: { type: Number, default: 0 },
    lng: { type: Number, default: 0 },
  },
  { _id: false }
);

const locationSchema = new Schema<IPropertyLocation>(
  {
    address: { type: String, required: [true, 'Address is required'], trim: true },
    city: { type: String, required: [true, 'City is required'], trim: true },
    state: { type: String, required: [true, 'State is required'], trim: true },
    pincode: {
      type: String,
      required: [true, 'Pincode is required'],
      match: [/^\d{6}$/, 'Pincode must be 6 digits'],
    },
    landmark: { type: String, trim: true, default: '' },
    coordinates: { type: coordinatesSchema, default: () => ({ lat: 0, lng: 0 }) },
  },
  { _id: false }
);

const propertySchema = new Schema<IProperty>(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [10, 'Title must be at least 10 characters'],
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    slug: {
      type: String,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [20, 'Description must be at least 20 characters'],
      maxlength: [5000, 'Description cannot exceed 5000 characters'],
    },
    type: {
      type: String,
      required: [true, 'Property type is required'],
      enum: {
        values: ['apartment', 'house', 'villa', 'plot', 'commercial', 'farmhouse', 'pg', 'studio'],
        message: 'Invalid property type',
      },
    },
    listingType: {
      type: String,
      required: [true, 'Listing type is required'],
      enum: {
        values: ['sale', 'rent', 'lease'],
        message: 'Listing type must be sale, rent, or lease',
      },
    },
    status: {
      type: String,
      enum: {
        values: ['pending', 'approved', 'rejected', 'sold', 'rented'],
        message: 'Invalid property status',
      },
      default: 'pending',
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [0, 'Price cannot be negative'],
    },
    priceType: {
      type: String,
      enum: {
        values: ['fixed', 'negotiable'],
        message: 'Price type must be fixed or negotiable',
      },
      default: 'negotiable',
    },
    area: {
      value: {
        type: Number,
        required: [true, 'Area value is required'],
        min: [0, 'Area cannot be negative'],
      },
      unit: {
        type: String,
        enum: {
          values: ['sqft', 'sqm', 'sqyard'],
          message: 'Area unit must be sqft, sqm, or sqyard',
        },
        default: 'sqft',
      },
    },
    bedrooms: {
      type: Number,
      min: [0, 'Bedrooms cannot be negative'],
      default: 0,
    },
    bathrooms: {
      type: Number,
      min: [0, 'Bathrooms cannot be negative'],
      default: 0,
    },
    floors: {
      type: Number,
      min: [0, 'Floor number cannot be negative'],
      default: 0,
    },
    totalFloors: {
      type: Number,
      min: [0, 'Total floors cannot be negative'],
      default: 0,
    },
    furnishing: {
      type: String,
      enum: {
        values: ['unfurnished', 'semi-furnished', 'fully-furnished'],
        message: 'Invalid furnishing type',
      },
      default: 'unfurnished',
    },
    facing: {
      type: String,
      enum: {
        values: ['north', 'south', 'east', 'west', 'north-east', 'north-west', 'south-east', 'south-west'],
        message: 'Invalid facing direction',
      },
      default: 'north',
    },
    age: {
      type: Number,
      min: [0, 'Property age cannot be negative'],
      default: 0,
    },
    location: {
      type: locationSchema,
      required: [true, 'Location is required'],
    },
    images: {
      type: [propertyImageSchema],
      default: [],
    },
    amenities: {
      type: [String],
      default: [],
    },
    owner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner is required'],
    },
    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    views: {
      type: Number,
      default: 0,
      min: 0,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    postedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Auto-generate slug from title
propertySchema.pre('save', async function (this: IProperty, next) {
  if (!this.isModified('title')) return next();

  const baseSlug = slugify(this.title, {
    lower: true,
    strict: true,
    trim: true,
  });

  // Add unique suffix to prevent duplicates
  const timestamp = Date.now().toString(36);
  const randomSuffix = Math.random().toString(36).substring(2, 6);
  this.slug = `${baseSlug}-${timestamp}-${randomSuffix}`;

  next();
});

// Indexes for performance (slug index is auto-created by unique:true above)
propertySchema.index({ status: 1 });
propertySchema.index({ type: 1 });
propertySchema.index({ listingType: 1 });
propertySchema.index({ 'location.city': 1 });
propertySchema.index({ 'location.state': 1 });
propertySchema.index({ price: 1 });
propertySchema.index({ owner: 1 });
propertySchema.index({ isFeatured: 1, status: 1 });
propertySchema.index({ createdAt: -1 });
propertySchema.index({ views: -1 });
propertySchema.index({
  title: 'text',
  description: 'text',
  'location.city': 'text',
  'location.address': 'text',
});

const Property = mongoose.model<IProperty>('Property', propertySchema);

export default Property;
