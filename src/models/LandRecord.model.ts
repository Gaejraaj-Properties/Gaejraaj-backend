import mongoose, { Document, Schema, Types } from 'mongoose';

export type VerificationStatus = 'pending' | 'verified' | 'disputed' | 'unverified';

export interface ILandRecord extends Document {
  property: Types.ObjectId;
  state: string;
  district: string;
  tehsil: string;
  village: string;
  khasraNumber: string;
  khautaniNumber: string;
  ownerNameAsPerRecord: string;
  areaAsPerRecord: string;
  verificationStatus: VerificationStatus;
  verifiedBy?: Types.ObjectId;
  verifiedAt?: Date;
  govPortalUrl: string;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const LandRecordSchema = new Schema<ILandRecord>(
  {
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
    state: { type: String, required: true, trim: true },
    district: { type: String, trim: true, default: '' },
    tehsil: { type: String, trim: true, default: '' },
    village: { type: String, trim: true, default: '' },
    khasraNumber: { type: String, trim: true, default: '' },
    khautaniNumber: { type: String, trim: true, default: '' },
    ownerNameAsPerRecord: { type: String, trim: true, default: '' },
    areaAsPerRecord: { type: String, trim: true, default: '' },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'disputed', 'unverified'],
      default: 'pending',
    },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    govPortalUrl: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model<ILandRecord>('LandRecord', LandRecordSchema);
