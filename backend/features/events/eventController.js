import Event from './eventModel.js';
import Registration from '../registrations/registrationModel.js';
import PaymentProof from '../payments/paymentModel.js';
import { Album } from '../gallery/galleryModel.js';
import { AppError } from '../../utils/AppError.js';
import { saveUploadedFile } from '../../utils/fileStorage.js';
import { attachLiveEventCounts, recalculateEventConfirmedCount } from '../../utils/eventCount.js';
import { normalizeEventBaseCode } from '../../utils/ticketCode.js';

const slugify = (text) => {
  return (text || '')
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-')
    .replace(/^-+|-+$/g, '');
};

export const uploadEventPoster = async (req, res, next) => {
  const file = req.file || (req.files && req.files[0]);
  if (!file) {
    return next(new AppError('No poster file uploaded. Please attach an image file.', 400));
  }

  const customName = `poster_${Date.now()}`;
  const posterUrl = await saveUploadedFile(file, 'posters', customName);

  res.status(200).json({
    success: true,
    message: 'Event poster uploaded successfully',
    posterUrl,
    url: posterUrl,
  });
};

export const uploadPaymentQr = async (req, res, next) => {
  const file = req.file || (req.files && req.files[0]);
  if (!file) {
    return next(new AppError('No payment QR image uploaded. Please attach an image file.', 400));
  }

  const customName = `payment_qr_${Date.now()}`;
  const paymentQrUrl = await saveUploadedFile(file, 'payments', customName);

  res.status(200).json({
    success: true,
    message: 'Payment UPI QR code uploaded successfully',
    paymentQrUrl,
    url: paymentQrUrl,
  });
};

export const getAllEvents = async (req, res) => {
  const { category, isPaid, status, search, featured } = req.query;
  const filter = {};

  if (category && category !== 'ALL') filter.category = category;
  if (isPaid !== undefined && isPaid !== '') filter.isPaid = isPaid === 'true';
  if (status && status.toUpperCase() !== 'ALL') {
    filter.status = status;
  } else if (!status) {
    filter.status = 'PUBLISHED';
  }
  if (featured === 'true') filter.isFeatured = true;

  if (search) {
    filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { shortDescription: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }

  const rawEvents = await Event.find(filter).sort({ startDate: -1, eventDate: -1, createdAt: -1 }).lean();
  const events = await attachLiveEventCounts(rawEvents);

  res.status(200).json({
    success: true,
    count: events.length,
    events,
  });
};

export const getEventBySlug = async (req, res, next) => {
  const { slug } = req.params;
  const rawEvent = await Event.findOne({
    $or: [{ slug }, { _id: slug.match(/^[0-9a-fA-F]{24}$/) ? slug : null }],
  }).lean();
  if (!rawEvent) {
    return next(new AppError(`Event not found with slug/id: ${slug}`, 404));
  }

  const event = await attachLiveEventCounts(rawEvent);

  res.status(200).json({
    success: true,
    event,
  });
};

export const createEvent = async (req, res) => {
  const eventData = { ...(req.validatedBody || req.body) };
  delete eventData.feeInRupees;
  delete eventData.feeAmount;

  let baseSlug = eventData.slug ? slugify(eventData.slug) : slugify(eventData.title);
  if (!baseSlug) {
    baseSlug = `aces-event-${Date.now().toString().slice(-4)}`;
  }

  let slug = baseSlug;
  const existing = await Event.findOne({ slug });
  if (existing) {
    slug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
  }

  const rawBody = req.validatedBody || req.body;
  const fee =
    rawBody.fee > 0
      ? Number(rawBody.fee)
      : rawBody.feeAmountInPaise > 0
      ? Number(rawBody.feeAmountInPaise)
      : rawBody.feeAmount > 0
      ? Number(rawBody.feeAmount)
      : rawBody.feeInRupees > 0
      ? Math.round(Number(rawBody.feeInRupees) * 100)
      : 0;

  let startDate = new Date();
  if (eventData.startDate) {
    const parsed = new Date(eventData.startDate);
    if (!isNaN(parsed.getTime())) startDate = parsed;
  } else if (eventData.eventDate) {
    const parsed = new Date(eventData.eventDate);
    if (!isNaN(parsed.getTime())) startDate = parsed;
  }

  const registrationDeadline =
    eventData.registrationDeadline && !isNaN(new Date(eventData.registrationDeadline).getTime())
      ? new Date(eventData.registrationDeadline)
      : null;

  const endDate =
    eventData.endDate && !isNaN(new Date(eventData.endDate).getTime())
      ? new Date(eventData.endDate)
      : null;

  const paymentDeadline =
    eventData.paymentDeadline && !isNaN(new Date(eventData.paymentDeadline).getTime())
      ? new Date(eventData.paymentDeadline)
      : null;

  const rawCode = eventData.eventCode || slug || eventData.title;
  const eventCode = normalizeEventBaseCode(rawCode, slug);
  const paymentQrUrl = eventData.paymentQrUrl || eventData.upiQrCodeUrl || '';
  const paymentUpiId = eventData.paymentUpiId || eventData.upiId || 'aces.kbtcoe@upi';
  const normalizedCapacity =
    eventData.capacity === '' || eventData.capacity === undefined ? null : eventData.capacity;
  const normalizedMaxCap =
    eventData.maxCapacity === '' || eventData.maxCapacity === undefined
      ? normalizedCapacity
      : eventData.maxCapacity;

  const newEvent = await Event.create({
    ...eventData,
    slug,
    eventCode,
    posterUrl: eventData.posterUrl || '/assets/aces-team.jpg',
    paymentQrUrl,
    upiQrCodeUrl: paymentQrUrl,
    paymentUpiId,
    upiId: paymentUpiId,
    fee: eventData.isPaid ? fee : 0,
    feeAmountInPaise: eventData.isPaid ? fee : 0,
    startDate,
    eventDate: startDate,
    registrationDeadline,
    endDate,
    paymentDeadline,
    capacity: normalizedCapacity,
    maxCapacity: normalizedMaxCap,
    createdBy: req.userId,
  });

  res.status(201).json({
    success: true,
    message: 'Event created successfully',
    event: newEvent,
  });
};

export const updateEvent = async (req, res, next) => {
  const { id } = req.params;
  const rawBody = req.validatedBody || req.body;
  const eventData = { ...rawBody };
  delete eventData.feeInRupees;
  delete eventData.feeAmount;

  const event = await Event.findById(id);
  if (!event) {
    return next(new AppError('Event not found', 404));
  }

  if (eventData.slug === '' || eventData.slug === null) {
    delete eventData.slug;
  }
  if (eventData.eventCode === '' || eventData.eventCode === null) {
    delete eventData.eventCode;
  } else if (eventData.eventCode) {
    eventData.eventCode = normalizeEventBaseCode(eventData.eventCode);
  }

  if (eventData.title && eventData.title !== event.title && !eventData.slug) {
    const candidateSlug = slugify(eventData.title);
    if (candidateSlug) {
      const collision = await Event.findOne({ slug: candidateSlug, _id: { $ne: id } });
      eventData.slug = collision
        ? `${candidateSlug}-${Date.now().toString().slice(-4)}`
        : candidateSlug;
    }
  }

  if (eventData.isPaid === false) {
    eventData.fee = 0;
    eventData.feeAmountInPaise = 0;
  } else {
    const resolvedFee =
      rawBody.fee !== undefined
        ? rawBody.fee
        : rawBody.feeAmountInPaise !== undefined
        ? rawBody.feeAmountInPaise
        : rawBody.feeAmount !== undefined
        ? rawBody.feeAmount
        : rawBody.feeInRupees !== undefined
        ? Math.round(Number(rawBody.feeInRupees) * 100)
        : undefined;
    if (resolvedFee !== undefined) {
      eventData.fee = resolvedFee;
      eventData.feeAmountInPaise = resolvedFee;
    }
  }

  if (eventData.paymentQrUrl !== undefined) {
    eventData.upiQrCodeUrl = eventData.paymentQrUrl;
  } else if (eventData.upiQrCodeUrl !== undefined) {
    eventData.paymentQrUrl = eventData.upiQrCodeUrl;
  }

  if (eventData.paymentUpiId !== undefined) {
    eventData.upiId = eventData.paymentUpiId;
  } else if (eventData.upiId !== undefined) {
    eventData.paymentUpiId = eventData.upiId;
  }

  if (eventData.startDate) {
    const parsed = new Date(eventData.startDate);
    if (!isNaN(parsed.getTime())) {
      eventData.startDate = parsed;
      eventData.eventDate = parsed;
    }
  } else if (eventData.startDate === '' || eventData.startDate === null) {
    delete eventData.startDate;
    delete eventData.eventDate;
  }

  if (eventData.registrationDeadline === '' || eventData.registrationDeadline === null) {
    eventData.registrationDeadline = null;
  } else if (eventData.registrationDeadline) {
    const parsed = new Date(eventData.registrationDeadline);
    if (!isNaN(parsed.getTime())) eventData.registrationDeadline = parsed;
  }

  if (eventData.endDate === '' || eventData.endDate === null) {
    eventData.endDate = null;
  } else if (eventData.endDate) {
    const parsed = new Date(eventData.endDate);
    if (!isNaN(parsed.getTime())) eventData.endDate = parsed;
  }

  if (eventData.capacity === '') eventData.capacity = null;
  if (eventData.maxCapacity === '') eventData.maxCapacity = null;

  if (eventData.posterUrl === '') {
    eventData.posterUrl = '/assets/aces-team.jpg';
  }

  const updated = await Event.findByIdAndUpdate(id, eventData, {
    new: true,
    runValidators: true,
  });

  if (updated) {
    await recalculateEventConfirmedCount(updated._id);
  }
  const hydratedEvent = updated ? await attachLiveEventCounts(updated) : updated;

  // Auto-trigger non-blocking audit archive sync when event transitions to CLOSED / COMPLETED
  if (
    updated &&
    ['CLOSED', 'COMPLETED'].includes(updated.status) &&
    !['CLOSED', 'COMPLETED'].includes(event.status)
  ) {
    import('../payments/paymentController.js')
      .then((m) => m.syncEventAuditToDriveInternal?.(updated._id.toString()))
      .catch(() => {});
  }

  res.status(200).json({
    success: true,
    message: 'Event updated successfully',
    event: hydratedEvent,
  });
};

export const deleteEvent = async (req, res, next) => {
  const { id } = req.params;
  const event = await Event.findByIdAndDelete(id);
  if (!event) {
    return next(new AppError('Event not found', 404));
  }

  await Promise.all([
    Registration.deleteMany({ eventId: id }),
    PaymentProof.deleteMany({ eventId: id }),
    Album.updateMany({ eventId: id }, { $unset: { eventId: '' } }),
  ]);

  res.status(200).json({
    success: true,
    message: 'Event and associated registrations deleted successfully',
  });
};
