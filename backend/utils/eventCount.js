import Event from '../features/events/eventModel.js';
import Registration from '../features/registrations/registrationModel.js';

const VERIFIED_PAYMENT_STATUSES = ['VERIFIED', 'PAYMENT_VERIFIED'];
const ACTIVE_FREE_STATUSES = ['REGISTERED', 'CONFIRMED', 'ATTENDED'];
const INVALID_FREE_PAYMENT_STATUSES = [
  'REJECTED',
  'PAYMENT_FAILED',
  'AWAITING_PAYMENT',
  'PROOF_SUBMITTED',
  'PAYMENT_SUBMITTED',
];

/**
 * Returns the MongoDB filter matching confirmed registrations for an event.
 * Paid events strictly count verified payments only; free events count active non-cancelled registrations.
 */
export function getConfirmedRegistrationFilter(eventId, isPaid = false) {
  if (isPaid) {
    return {
      eventId,
      status: { $ne: 'CANCELLED' },
      paymentStatus: { $in: VERIFIED_PAYMENT_STATUSES },
    };
  }
  return {
    eventId,
    status: { $in: ACTIVE_FREE_STATUSES },
    paymentStatus: { $nin: INVALID_FREE_PAYMENT_STATUSES },
  };
}

/**
 * Recomputes and persists exact confirmed participant counts on the Event document.
 */
export async function recalculateEventConfirmedCount(eventId) {
  const event = await Event.findById(eventId).select('_id isPaid');
  if (!event) return 0;

  const filter = getConfirmedRegistrationFilter(event._id, Boolean(event.isPaid));
  const confirmedCount = await Registration.countDocuments(filter);

  await Event.findByIdAndUpdate(event._id, {
    registeredCount: confirmedCount,
    registrationCount: confirmedCount,
  });

  return confirmedCount;
}

/**
 * Computes live confirmed counts across one or more events in a single aggregation query
 * so public pages and Admin Desk never display stale cached or unverified paid counts.
 */
export async function attachLiveEventCounts(eventsInput) {
  const isArray = Array.isArray(eventsInput);
  const events = isArray ? eventsInput : eventsInput ? [eventsInput] : [];
  if (events.length === 0) return isArray ? [] : null;

  const eventIds = events.map((e) => e._id).filter(Boolean);
  const stats = await Registration.aggregate([
    {
      $match: {
        eventId: { $in: eventIds },
        status: { $ne: 'CANCELLED' },
      },
    },
    {
      $group: {
        _id: '$eventId',
        verifiedPaidCount: {
          $sum: {
            $cond: [{ $in: ['$paymentStatus', VERIFIED_PAYMENT_STATUSES] }, 1, 0],
          },
        },
        confirmedFreeCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $in: ['$status', ACTIVE_FREE_STATUSES] },
                  { $not: [{ $in: ['$paymentStatus', INVALID_FREE_PAYMENT_STATUSES] }] },
                ],
              },
              1,
              0,
            ],
          },
        },
        pendingCount: {
          $sum: {
            $cond: [
              {
                $in: ['$paymentStatus', ['AWAITING_PAYMENT', 'PROOF_SUBMITTED', 'PAYMENT_SUBMITTED']],
              },
              1,
              0,
            ],
          },
        },
        totalSubmissions: { $sum: 1 },
      },
    },
  ]);

  const byId = new Map(stats.map((row) => [String(row._id), row]));

  const hydrated = events.map((evDoc) => {
    const obj = typeof evDoc.toObject === 'function' ? evDoc.toObject() : { ...evDoc };
    const row = byId.get(String(obj._id));
    const confirmed = row
      ? obj.isPaid
        ? row.verifiedPaidCount
        : row.confirmedFreeCount
      : 0;

    return {
      ...obj,
      registeredCount: confirmed,
      registrationCount: confirmed,
      confirmedCount: confirmed,
      pendingRegistrationsCount: row?.pendingCount || 0,
      totalSubmissionsCount: row?.totalSubmissions || 0,
    };
  });

  return isArray ? hydrated : hydrated[0];
}
