import mongoose from 'mongoose';

const mediaItemSchema = new mongoose.Schema(
  {
    albumId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Album',
      required: true,
      index: true,
    },
    mediaType: {
      type: String,
      enum: ['IMAGE', 'VIDEO'],
      default: 'IMAGE',
    },
    url: {
      type: String,
      required: true,
    },
    caption: {
      type: String,
      trim: true,
    },
    altText: {
      type: String,
      trim: true,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    displayOrder: {
      type: Number,
      default: 100,
    },
  },
  {
    timestamps: true,
  }
);

const albumSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    category: {
      type: String,
      trim: true,
      default: 'EVENT',
    },
    description: {
      type: String,
      trim: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
    },
    eventDate: {
      type: Date,
      default: Date.now,
    },
    coverMediaUrl: {
      type: String,
      default: '/assets/aces-team.jpg',
    },
    coverImageUrl: {
      type: String,
      default: '/assets/aces-team.jpg',
    },
    driveLink: {
      type: String,
      trim: true,
      default: '',
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
    displayOrder: {
      type: Number,
      default: 100,
    },
    mediaCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

mediaItemSchema.index({ albumId: 1, displayOrder: 1, createdAt: 1 });
albumSchema.index({ isPublished: 1, eventDate: -1, displayOrder: 1 });

export const Album = mongoose.model('Album', albumSchema);
export const MediaItem = mongoose.model('MediaItem', mediaItemSchema);

export default { Album, MediaItem };
