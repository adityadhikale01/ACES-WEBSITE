import mongoose from 'mongoose';

const paymentProofSchema = new mongoose.Schema(
  {
    registrationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Registration',
      required: true,
      index: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      index: true,
    },
    amountInPaise: {
      type: Number,
      required: true,
    },
    expectedAmount: {
      type: Number,
    },
    utrNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    utrReference: {
      type: String,
      trim: true,
      uppercase: true,
    },
    payerUpiId: {
      type: String,
      trim: true,
    },
    receiptData: {
      type: Buffer,
    },
    receiptMimeType: {
      type: String,
      default: 'image/png',
    },
    receiptUrl: {
      type: String,
    },
    verificationStatus: {
      type: String,
      enum: ['PENDING', 'VERIFIED', 'REJECTED'],
      default: 'PENDING',
      index: true,
    },
    status: {
      type: String,
      enum: ['PENDING', 'PROOF_SUBMITTED', 'VERIFIED', 'REJECTED'],
      default: 'PENDING',
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    adminDecisionBy: {
      type: String,
      trim: true,
    },
    verifiedAt: {
      type: Date,
    },
    adminNotes: {
      type: String,
      trim: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    driveFileId: {
      type: String,
      trim: true,
      default: '',
    },
    driveUrl: {
      type: String,
      trim: true,
      default: '',
    },
    driveFolderUrl: {
      type: String,
      trim: true,
      default: '',
    },
    driveAccountEmail: {
      type: String,
      trim: true,
      default: '',
    },
    driveSyncedAt: {
      type: Date,
    },
    cleanedFromCloudinary: {
      type: Boolean,
      default: false,
    },
    cleanedFromMongo: {
      type: Boolean,
      default: false,
    },
    storageCleanedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

export const PaymentProof = mongoose.model('PaymentProof', paymentProofSchema);
export default PaymentProof;
