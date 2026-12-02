import { cleanupExpiredAuditMediaBatchInternal } from '../features/payments/paymentController.js';

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const INITIAL_DELAY_MS = 15 * 1000;

let schedulerTimer = null;
let initialTimer = null;

/**
 * Starts the automatic 7-day post-event audit archive & payment-image cleanup job.
 * Active automatically in `production` mode (or when `ENABLE_AUTO_AUDIT_CLEANUP=true`)
 * so Cloudinary Free and MongoDB Atlas Free storage stay lean after events conclude.
 */
export function startAuditRetentionScheduler() {
  const shouldRun =
    process.env.NODE_ENV === 'production' ||
    process.env.ENABLE_AUTO_AUDIT_CLEANUP === 'true';

  if (!shouldRun || schedulerTimer) {
    return null;
  }

  const runPass = async (triggerLabel) => {
    try {
      const summary = await cleanupExpiredAuditMediaBatchInternal({ retentionDays: 7 });
      if (summary.checkedCount > 0) {
        console.log(
          `[AuditRetention:${triggerLabel}] Checked ${summary.checkedCount} ended event(s); completed 7-day archive & image cleanup on ${summary.purgedEventsCount}.`
        );
      }
    } catch (err) {
      console.warn(`[AuditRetention:${triggerLabel}] Warning:`, err.message);
    }
  };

  initialTimer = setTimeout(() => {
    runPass('startup');
  }, INITIAL_DELAY_MS);
  if (typeof initialTimer.unref === 'function') initialTimer.unref();

  schedulerTimer = setInterval(() => {
    runPass('interval');
  }, SIX_HOURS_MS);
  if (typeof schedulerTimer.unref === 'function') schedulerTimer.unref();

  return () => {
    if (initialTimer) clearTimeout(initialTimer);
    if (schedulerTimer) clearInterval(schedulerTimer);
    initialTimer = null;
    schedulerTimer = null;
  };
}

export default startAuditRetentionScheduler;
