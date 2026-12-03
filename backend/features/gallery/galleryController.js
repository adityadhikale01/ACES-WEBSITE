import { Album, MediaItem } from './galleryModel.js';
import { AppError } from '../../utils/AppError.js';
import { saveUploadedFile } from '../../utils/fileStorage.js';

const slugify = (text) => {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-');
};

export const getAllAlbums = async (req, res) => {
  const { category } = req.query;
  const filter = { isPublished: true };
  if (category && category !== 'ALL') filter.category = category;

  const albums = await Album.find(filter)
    .populate('eventId', 'title eventCode startDate')
    .sort({ eventDate: -1, displayOrder: 1 })
    .lean();

  res.status(200).json({
    success: true,
    count: albums.length,
    albums,
  });
};

export const getAllAlbumsAdmin = async (req, res) => {
  const albums = await Album.find()
    .populate('eventId', 'title eventCode startDate')
    .sort({ eventDate: -1, createdAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    count: albums.length,
    albums,
  });
};

export const getAlbumById = async (req, res, next) => {
  const { id } = req.params;
  const album = await Album.findOne({
    $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { slug: id }],
  })
    .populate('eventId', 'title eventCode startDate venue')
    .lean();

  if (!album) {
    return next(new AppError('Album not found', 404));
  }

  const media = await MediaItem.find({ albumId: album._id })
    .sort({ displayOrder: 1, createdAt: 1 })
    .lean();

  res.status(200).json({
    success: true,
    album,
    media,
  });
};

export const createAlbum = async (req, res, next) => {
  const data = { ...(req.validatedBody || req.body) };
  if (!data.title?.trim()) {
    return next(new AppError('Album title is required', 400));
  }

  let baseSlug = data.slug ? slugify(data.slug) : slugify(data.title);
  if (!baseSlug) {
    baseSlug = `aces-album-${Date.now().toString().slice(-4)}`;
  }

  let slug = baseSlug;
  const existing = await Album.findOne({ slug });
  if (existing) {
    slug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
  }

  const cover = data.coverImageUrl || data.coverMediaUrl || '/assets/aces-team.jpg';
  const parsedDate =
    data.eventDate && !isNaN(new Date(data.eventDate).getTime())
      ? new Date(data.eventDate)
      : new Date();

  const album = await Album.create({
    ...data,
    title: data.title.trim(),
    slug,
    category: data.category || 'EVENT',
    eventDate: parsedDate,
    coverImageUrl: cover,
    coverMediaUrl: cover,
    driveLink: (data.driveLink || '').trim(),
    eventId: data.eventId || undefined,
  });

  res.status(201).json({
    success: true,
    message: 'Past Event Gallery Album created successfully',
    album,
  });
};

export const updateAlbum = async (req, res, next) => {
  const { id } = req.params;
  const data = { ...(req.validatedBody || req.body) };

  if (data.slug === '' || data.slug === null) {
    delete data.slug;
  }
  if (data.coverImageUrl !== undefined || data.coverMediaUrl !== undefined) {
    const cover = data.coverImageUrl || data.coverMediaUrl || '/assets/aces-team.jpg';
    data.coverImageUrl = cover;
    data.coverMediaUrl = cover;
  }
  if (data.driveLink !== undefined) {
    data.driveLink = (data.driveLink || '').trim();
  }
  if (data.eventId === '') {
    data.eventId = undefined;
  }
  if (data.eventDate === '' || data.eventDate === null) {
    delete data.eventDate;
  } else if (data.eventDate) {
    const parsed = new Date(data.eventDate);
    if (!isNaN(parsed.getTime())) data.eventDate = parsed;
  }

  const album = await Album.findByIdAndUpdate(id, data, {
    new: true,
    runValidators: true,
  });
  if (!album) {
    return next(new AppError('Album not found', 404));
  }

  res.status(200).json({
    success: true,
    message: 'Album updated successfully',
    album,
  });
};

export const deleteAlbum = async (req, res, next) => {
  const { id } = req.params;
  const album = await Album.findByIdAndDelete(id);
  if (!album) {
    return next(new AppError('Album not found', 404));
  }

  await MediaItem.deleteMany({ albumId: id });

  res.status(200).json({
    success: true,
    message: 'Album deleted',
  });
};

export const uploadAlbumCover = async (req, res, next) => {
  const file = req.file || (req.files && req.files[0]);
  if (!file) {
    return next(new AppError('No cover image file uploaded', 400));
  }

  try {
    const url = await saveUploadedFile(file, 'media', `album_cover_${Date.now()}`);
    res.status(200).json({
      success: true,
      message: 'Album cover photo uploaded successfully',
      coverUrl: url,
      coverImageUrl: url,
      url,
    });
  } catch (err) {
    next(err);
  }
};

export const uploadMediaToAlbum = async (req, res, next) => {
  const { albumId } = req.params;
  const file = req.file || (req.files && req.files[0]);
  const { caption, altText, isFeatured } = req.body;

  if (!file) {
    return next(new AppError('Media file is required', 400));
  }

  const album = await Album.findById(albumId);
  if (!album) {
    return next(new AppError('Album not found', 404));
  }

  const isVideo =
    Boolean(file.mimetype?.startsWith('video/')) ||
    /\.(mp4|webm|mov|m4v|ogg|mkv)$/i.test(file.originalname || '');
  const mediaUrl = await saveUploadedFile(file, 'media', `gallery_${albumId.slice(-6)}_${Date.now()}`);

  const media = await MediaItem.create({
    albumId,
    url: mediaUrl,
    mediaType: isVideo ? 'VIDEO' : 'IMAGE',
    caption: caption || '',
    altText: altText || '',
    isFeatured: isFeatured === 'true' || isFeatured === true,
  });

  const needsDefaultCover =
    !album.coverImageUrl ||
    album.coverImageUrl === '/assets/aces-team.jpg' ||
    album.coverMediaUrl === '/assets/aces-team.jpg';

  await Album.findByIdAndUpdate(albumId, {
    $inc: { mediaCount: 1 },
    ...(needsDefaultCover && !isVideo
      ? { coverMediaUrl: mediaUrl, coverImageUrl: mediaUrl }
      : {}),
  });

  res.status(201).json({
    success: true,
    message: 'Media uploaded to album',
    media,
    item: media,
  });
};

export const deleteMediaFromAlbum = async (req, res, next) => {
  const { albumId, mediaId } = req.params;
  const media = await MediaItem.findOneAndDelete({ _id: mediaId, albumId });
  if (!media) {
    return next(new AppError('Media item not found', 404));
  }

  await Album.findByIdAndUpdate(albumId, {
    $inc: { mediaCount: -1 },
  });

  res.status(200).json({
    success: true,
    message: 'Media deleted',
  });
};

export const getLegacyGallery = async (req, res) => {
  const media = await MediaItem.find().sort({ createdAt: -1 }).limit(30);
  res.status(200).json({
    success: true,
    count: media.length,
    items: media,
    galleryItems: media,
  });
};
