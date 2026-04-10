import mongoose, { Document, Schema, Types } from 'mongoose';

export type InquiryStatus = 'new' | 'read' | 'replied' | 'closed';

export interface IInquiry extends Document {
  _id: Types.ObjectId;
  property: Types.ObjectId | null;
  sender: Types.ObjectId | null;
  senderName: string;
  senderEmail: string;
  senderPhone: string;
  message: string;
  status: InquiryStatus;
  createdAt: Date;
  updatedAt: Date;
}

const inquirySchema = new Schema<IInquiry>(
  {
    property: {
      type: Schema.Types.ObjectId,
      ref: 'Property',
      default: null,
    },
    sender: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    senderName: {
      type: String,
      required: [true, 'Sender name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    senderEmail: {
      type: String,
      required: [true, 'Sender email is required'],
      lowercase: true,
      trim: true,
      match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email'],
    },
    senderPhone: {
      type: String,
      required: [true, 'Sender phone is required'],
      trim: true,
      match: [/^[+]?[\d\s\-()]{7,15}$/, 'Please provide a valid phone number'],
    },
    message: {
      type: String,
      required: [true, 'Message is required'],
      trim: true,
      minlength: [10, 'Message must be at least 10 characters'],
      maxlength: [2000, 'Message cannot exceed 2000 characters'],
    },
    status: {
      type: String,
      enum: {
        values: ['new', 'read', 'replied', 'closed'],
        message: 'Status must be one of: new, read, replied, closed',
      },
      default: 'new',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
inquirySchema.index({ property: 1 });
inquirySchema.index({ sender: 1 });
inquirySchema.index({ status: 1 });
inquirySchema.index({ createdAt: -1 });
inquirySchema.index({ senderEmail: 1 });

const Inquiry = mongoose.model<IInquiry>('Inquiry', inquirySchema);

export default Inquiry;
