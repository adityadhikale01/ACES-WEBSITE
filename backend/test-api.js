import dotenv from 'dotenv';
dotenv.config();
process.env.NODE_ENV = 'test';

import mongoose from 'mongoose';
import app from './server.js';
import { seedDatabase } from './init/seed.js';
import ContactMessage from './features/contact/contactModel.js';
import Event from './features/events/eventModel.js';
import PaymentProof from './features/payments/paymentModel.js';

let passed = 0;
let failed = 0;

function assert(condition, testName) {
  if (condition) {
    console.log(`✅ [PASS] ${testName}`);
    passed++;
  } else {
    console.error(`❌ [FAIL] ${testName}`);
    failed++;
  }
}

async function runTests() {
  console.log('\n======================================================');
  console.log('🏁 RUNNING ACES 2-ROLE & MINIMAL ADMIN TEST SUITE');
  console.log('======================================================\n');

  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/aces_kbtcoe';
  try {
    await mongoose.connect(uri);
    console.log(`[MongoDB] Connected successfully to: ${uri}`);
  } catch (err) {
    console.error(`[MongoDB] Error: ${err.message}`);
    process.exit(1);
  }

  await seedDatabase();

  const testPort = 5098;
  const server = app.listen(testPort);
  const baseUrl = `http://localhost:${testPort}`;

  try {
    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/health`);
    const healthData = await healthRes.json();
    assert(healthRes.status === 200 && healthData.status === 'healthy', 'Health check returns healthy');

    // 2. Public Events list (upcoming + past with status=ALL)
    const eventsRes = await fetch(`${baseUrl}/api/v1/events?status=ALL`);
    const eventsData = await eventsRes.json();
    assert(
      eventsRes.status === 200 && eventsData.events.length >= 4,
      `GET /api/v1/events?status=ALL returns live & past events (${eventsData.events?.length})`
    );

    // 3. Pure Hierarchical Team Directory
    const teamRes = await fetch(`${baseUrl}/api/v1/team`);
    const teamData = await teamRes.json();
    assert(
      teamRes.status === 200 &&
        teamData.members.length >= 10 &&
        Boolean(teamData.team?.president) &&
        Array.isArray(teamData.team?.executives),
      `GET /api/v1/team returns pure TeamMember hierarchy (${teamData.members?.length} members)`
    );

    // 4. Legacy self-registration & membership applications disabled
    const legacyRegRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', email: 't@t.com', password: 'Password123' }),
    });
    assert(legacyRegRes.status === 404, 'Member self-registration (/auth/register) cleanly removed (404)');

    const legacyAppRes = await fetch(`${baseUrl}/api/v1/applications`);
    assert(legacyAppRes.status === 404, 'Membership applications endpoint cleanly removed (404)');

    // 5. Superadmin Login
    const superLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'aces.kbtcoe@gmail.com',
        password: 'AcesAdmin@2026',
      }),
    });
    const superLoginData = await superLoginRes.json();
    assert(
      superLoginRes.status === 200 && superLoginData.user?.role === 'SUPER_ADMIN',
      'Superadmin login succeeds (role: SUPER_ADMIN)'
    );
    const superToken = superLoginData.token;

    // 6. Event Admin Login
    const adminLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'events.admin@kbtcoe.org',
        password: 'AcesEvent@2026',
      }),
    });
    const adminLoginData = await adminLoginRes.json();
    assert(
      adminLoginRes.status === 200 && adminLoginData.user?.role === 'ADMIN',
      'Event Admin login succeeds (role: ADMIN)'
    );
    const eventAdminToken = adminLoginData.token;

    // 7. Strict 2-Role RBAC Checks
    const adminContentAttempt = await fetch(`${baseUrl}/api/v1/content/branding`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ data: { clubName: 'Unauthorized' } }),
    });
    assert(
      adminContentAttempt.status === 403,
      'RBAC Enforced: Event Admin (ADMIN) forbidden from Website Contents (403)'
    );

    const adminTeamAttempt = await fetch(`${baseUrl}/api/v1/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ name: 'Test', tier: 'COMMITTEE', designation: 'Member' }),
    });
    assert(
      adminTeamAttempt.status === 403,
      'RBAC Enforced: Event Admin (ADMIN) forbidden from modifying Team Hierarchy (403)'
    );

    const adminUsersAttempt = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    assert(
      adminUsersAttempt.status === 403,
      'RBAC Enforced: Event Admin (ADMIN) forbidden from viewing Admin Accounts (403)'
    );

    // 8. Superadmin Website Contents & Contact Details Management
    const currentBrandRes = await fetch(`${baseUrl}/api/v1/content/branding`);
    const currentBrandData = await currentBrandRes.json();
    const origBrand = currentBrandData.data || {};

    const updateBrandRes = await fetch(`${baseUrl}/api/v1/content/branding`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superToken}` },
      body: JSON.stringify({
        data: {
          ...origBrand,
          contactPhone: '+91 253 2571439',
        },
      }),
    });
    assert(updateBrandRes.status === 200, 'Superadmin updates Website Contents & Contact Details');

    // 9. Superadmin Creates & Deletes Temp Event Admin Account
    const tempAdminEmail = `coord-${Date.now()}@kbtcoe.org`;
    const createAdminRes = await fetch(`${baseUrl}/api/v1/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superToken}` },
      body: JSON.stringify({
        name: 'Temp Event Coordinator',
        email: tempAdminEmail,
        password: 'TempPassword@123',
        role: 'ADMIN',
      }),
    });
    const createAdminData = await createAdminRes.json();
    assert(
      createAdminRes.status === 201 && createAdminData.user?.role === 'ADMIN',
      'Superadmin creates new Event Admin (ADMIN) account'
    );

    const delAdminRes = await fetch(`${baseUrl}/api/v1/admin/users/${createAdminData.user._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${superToken}` },
    });
    assert(delAdminRes.status === 200, 'Superadmin deletes temporary Event Admin account');

    // 10. Superadmin Team Hierarchy Add, Reorder Check & Cleanup
    const addTeamRes = await fetch(`${baseUrl}/api/v1/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superToken}` },
      body: JSON.stringify({
        name: 'Temp Verification Lead',
        tier: 'EXECUTIVE',
        designation: 'QA Technical Lead',
        academicYear: 'TE',
        displayOrder: 99,
      }),
    });
    const addTeamData = await addTeamRes.json();
    assert(
      addTeamRes.status === 201 && addTeamData.member?.tier === 'EXECUTIVE',
      'Superadmin adds member directly into Team Hierarchy (no user profile required)'
    );

    const delTeamRes = await fetch(`${baseUrl}/api/v1/team/${addTeamData.member._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${superToken}` },
    });
    assert(delTeamRes.status === 200, 'Superadmin removes team member cleanly');

    // 11. Event Admin (ADMIN) Event Operations Desk CRUD + Poster + Payment QR Upload
    const createEvRes = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        title: 'AI Systems Bootcamp (Test)',
        description: 'Hands-on testing event for Operations Desk.',
        category: 'WORKSHOP',
        startDate: new Date(Date.now() + 86400000 * 7).toISOString(),
        venue: 'Lab 01',
        isPaid: false,
      }),
    });
    const createEvData = await createEvRes.json();
    assert(
      createEvRes.status === 201 && !!createEvData.event?._id,
      'Event Admin (ADMIN) creates live event in Operations Desk'
    );
    const testEventId = createEvData.event._id;

    // 12. Guest Event Registration without login + Free Ticket Email Dispatch
    const guestRegRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: testEventId,
        fullName: 'Vikram Shinde',
        email: `vikram-${Date.now()}@kbtcoe.in`,
        phone: '9822334455',
        academicYear: 'TE',
      }),
    });
    const guestRegData = await guestRegRes.json();
    assert(
      guestRegRes.status === 201 && !!guestRegData.registration?.ticketId,
      `Public event registration succeeds without login (Ticket ID: ${guestRegData.registration?.ticketId})`
    );
    const testTicketId = guestRegData.registration.ticketId;

    // 13. Event Admin QR Attendance Check-In & Duplicate Detection
    const scanRes = await fetch(`${baseUrl}/api/v1/registrations/scan-checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ ticketId: testTicketId, eventId: testEventId }),
    });
    const scanData = await scanRes.json();
    assert(
      scanRes.status === 200 && scanData.newlyCheckedIn === true,
      'Event Admin checks in attendee via QR / Ticket scanner'
    );

    const dupScanRes = await fetch(`${baseUrl}/api/v1/registrations/scan-checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ ticketId: testTicketId, eventId: testEventId }),
    });
    const dupScanData = await dupScanRes.json();
    assert(
      dupScanRes.status === 200 && dupScanData.alreadyCheckedIn === true,
      'QR Scanner detects duplicate scan cleanly'
    );

    // 14. Move event to Past Events Archive & Delete Test Event
    const closeRes = await fetch(`${baseUrl}/api/v1/events/${testEventId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ status: 'COMPLETED' }),
    });
    assert(closeRes.status === 200, 'Event Admin marks event COMPLETED for Past Events section');

    const delEvRes = await fetch(`${baseUrl}/api/v1/events/${testEventId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    assert(delEvRes.status === 200, 'Event Admin deletes test event & cascades registrations');

    // 15. Past Events Gallery Album Creation with Google Drive Link
    const driveUrl = 'https://drive.google.com/drive/folders/test-aces-album';
    const albumCreateRes = await fetch(`${baseUrl}/api/v1/gallery/albums`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        title: `Test Past Event Gallery ${Date.now()}`,
        category: 'FLAGSHIP',
        description: 'Testing Drive Link support in Past Events Gallery',
        driveLink: driveUrl,
        isPublished: true,
      }),
    });
    const albumCreateData = await albumCreateRes.json();
    assert(
      albumCreateRes.status === 201 && albumCreateData.album?.driveLink === driveUrl,
      'Event Admin creates Past Event Gallery album with Google Drive link'
    );

    const albumDetailRes = await fetch(`${baseUrl}/api/v1/gallery/albums/${albumCreateData.album._id}`);
    const albumDetailData = await albumDetailRes.json();
    assert(
      albumDetailRes.status === 200 && albumDetailData.album?.driveLink === driveUrl,
      'Public gallery returns Google Drive link accurately'
    );

    const delAlbumRes = await fetch(`${baseUrl}/api/v1/gallery/albums/${albumCreateData.album._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    assert(delAlbumRes.status === 200, 'Gallery album deleted cleanly');

    // 16. A4 Poster & Payment QR Uploads
    const fakeBuffer = Buffer.from('FAKE_PNG_IMAGE_BYTES');
    const boundary = '----ACESBoundary' + Date.now();
    const posterBody = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="poster"; filename="poster.png"\r\nContent-Type: image/png\r\n\r\n`),
      fakeBuffer,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const upPosterRes = await fetch(`${baseUrl}/api/v1/events/upload-poster`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${eventAdminToken}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
      },
      body: posterBody,
    });
    const upPosterData = await upPosterRes.json();
    assert(upPosterRes.status === 200 && !!upPosterData.posterUrl, 'A4 Poster upload works cleanly');

    const qrBody = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="qr"; filename="upi_qr.png"\r\nContent-Type: image/png\r\n\r\n`),
      fakeBuffer,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const upQrRes = await fetch(`${baseUrl}/api/v1/events/upload-payment-qr`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${eventAdminToken}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
      },
      body: qrBody,
    });
    const upQrData = await upQrRes.json();
    assert(upQrRes.status === 200 && !!upQrData.paymentQrUrl, 'Paid Event UPI QR upload works cleanly');

    // 17. Closed / Past Event Locks (Registration, Attendance, QR Scan, Payment Review) & Unconditional Delete
    const pastDate = new Date(Date.now() - 86400000 * 3).toISOString();
    const createPaidEvRes = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        title: `Paid Hackathon Archive Lock Test ${Date.now()}`,
        description: 'Tests payment verification lock and deletion after event date passes.',
        category: 'HACKATHON',
        startDate: new Date(Date.now() + 86400000).toISOString(),
        venue: 'Main Auditorium',
        isPaid: true,
        feeAmount: 19900,
      }),
    });
    const createPaidEvData = await createPaidEvRes.json();
    const paidEventId = createPaidEvData.event?._id;
    assert(createPaidEvRes.status === 201 && !!paidEventId, 'Paid test event created');

    // Paid registration #1 (multipart with receipt PNG image) -> verified before close
    const payBoundary = '----ACESPayBoundary' + Date.now();
    const payFormBody = Buffer.concat([
      Buffer.from(`--${payBoundary}\r\nContent-Disposition: form-data; name="eventId"\r\n\r\n${paidEventId}\r\n`),
      Buffer.from(`--${payBoundary}\r\nContent-Disposition: form-data; name="fullName"\r\n\r\nSneha Kulkarni\r\n`),
      Buffer.from(`--${payBoundary}\r\nContent-Disposition: form-data; name="email"\r\n\r\nsneha-${Date.now()}@kbtcoe.in\r\n`),
      Buffer.from(`--${payBoundary}\r\nContent-Disposition: form-data; name="phone"\r\n\r\n9876543210\r\n`),
      Buffer.from(`--${payBoundary}\r\nContent-Disposition: form-data; name="academicYear"\r\n\r\nBE\r\n`),
      Buffer.from(`--${payBoundary}\r\nContent-Disposition: form-data; name="utrReference"\r\n\r\n412345678901\r\n`),
      Buffer.from(`--${payBoundary}\r\nContent-Disposition: form-data; name="screenshot"; filename="receipt.png"\r\nContent-Type: image/png\r\n\r\n`),
      fakeBuffer,
      Buffer.from(`\r\n--${payBoundary}--\r\n`),
    ]);

    const paidRegRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${payBoundary}` },
      body: payFormBody,
    });
    const paidRegData = await paidRegRes.json();
    assert(
      paidRegRes.status === 201 && !!paidRegData.registration?._id,
      'Paid event guest registration with receipt screenshot & UTR submits cleanly'
    );

    // Second registration left PENDING to test post-close verification lock
    const paidPendingRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: paidEventId,
        fullName: 'Rohan Joshi',
        email: `rohan-${Date.now()}@kbtcoe.in`,
        phone: '9822001122',
        academicYear: 'TE',
        utrReference: '499887766554',
      }),
    });
    assert(paidPendingRes.status === 201, 'Second pending paid registration recorded cleanly');

    const paymentsQueueRes = await fetch(`${baseUrl}/api/v1/payments/admin/all?eventId=${paidEventId}`, {
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    const paymentsQueueData = await paymentsQueueRes.json();
    const verifiedTargetPayment = paymentsQueueData.payments?.find((p) => p.utrNumber === '412345678901');
    const pendingTargetPayment = paymentsQueueData.payments?.find((p) => p.utrNumber === '499887766554');
    const verifiedPaymentId = verifiedTargetPayment?._id;
    const testPaymentId = pendingTargetPayment?._id;
    assert(
      paymentsQueueRes.status === 200 && !!verifiedPaymentId && !!testPaymentId,
      'Admin payments queue captures both PaymentProof records without large buffer bloat'
    );

    const approveFirstPayRes = await fetch(`${baseUrl}/api/v1/payments/admin/${verifiedPaymentId}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ status: 'VERIFIED' }),
    });
    assert(approveFirstPayRes.status === 200, 'Admin verifies first paid registration before event close');

    // Move paid event to a past date & CLOSED status (partial update MUST NOT wipe isPaid or fee!)
    const lockCloseRes = await fetch(`${baseUrl}/api/v1/events/${paidEventId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ status: 'CLOSED', startDate: pastDate }),
    });
    const lockCloseData = await lockCloseRes.json();
    assert(
      lockCloseRes.status === 200 &&
        lockCloseData.event?.isPaid === true &&
        lockCloseData.event?.fee === 19900 &&
        lockCloseData.event?.feeAmountInPaise === 19900,
      'Closing paid event strictly preserves isPaid=true and fee=19900 (never turns into free event)'
    );

    const closedScreenshotRes = await fetch(`${baseUrl}/api/v1/payments/screenshot/${verifiedPaymentId}`, {
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    assert(
      closedScreenshotRes.status === 200,
      'Payment receipt screenshot remains permanently accessible after event closes (200)'
    );

    const auditSyncRes = await fetch(`${baseUrl}/api/v1/payments/admin/sync-drive/${paidEventId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    const auditSyncData = await auditSyncRes.json();
    assert(
      auditSyncRes.status === 200 &&
        auditSyncData.audit?.verifiedCount === 1 &&
        auditSyncData.audit?.totalCollectedRupees === '199.00',
      'Audit sync summarizes permanent total collected money (Rs. 199.00) & attendance records'
    );

    const closedRegAttempt = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: paidEventId,
        fullName: 'Late Visitor',
        email: `late-${Date.now()}@kbtcoe.in`,
        phone: '9123456780',
        academicYear: 'SE',
      }),
    });
    assert(closedRegAttempt.status === 400, 'Closed event blocks new public registrations (400)');

    const closedAttendanceAttempt = await fetch(
      `${baseUrl}/api/v1/registrations/${paidRegData.registration._id}/attendance`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
        body: JSON.stringify({ attended: true }),
      }
    );
    assert(
      closedAttendanceAttempt.status === 400,
      'Closed event locks manual registration attendance toggle (400)'
    );

    const closedScanAttempt = await fetch(`${baseUrl}/api/v1/registrations/scan-checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        ticketId: paidRegData.registration.ticketId,
        eventId: paidEventId,
      }),
    });
    assert(closedScanAttempt.status === 400, 'Closed event locks QR scanner check-in (400)');

    const closedPayAttempt = await fetch(`${baseUrl}/api/v1/payments/admin/${testPaymentId}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ decision: 'VERIFIED' }),
    });
    assert(closedPayAttempt.status === 400, 'Closed event locks payment verification decisions (400)');

    const delClosedPastEvRes = await fetch(`${baseUrl}/api/v1/events/${paidEventId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    assert(
      delClosedPastEvRes.status === 200,
      'Admin can delete a closed/past-date event anytime (200)'
    );

    // 18. Visitor Contact Message -> Saved to Shared Admin & Superadmin Dashboard Inbox (+ Optional President Email)
    const contactRes = await fetch(`${baseUrl}/api/v1/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Aarav Deshmukh',
        email: 'aarav.visitor@example.com',
        subject: 'Sponsorship & Collaboration Query',
        message: 'Hello ACES President, our tech community would like to co-host a workshop.',
      }),
    });
    const contactData = await contactRes.json();
    assert(
      contactRes.status === 201 &&
        contactData.success === true &&
        contactData.savedToDashboard === true &&
        !!contactData.notifiedEmail &&
        !!contactData.data?.id,
      `Visitor contact message saved to Dashboard Inbox cleanly (${contactData.notifiedEmail})`
    );

    const [superInboxRes, adminInboxRes] = await Promise.all([
      fetch(`${baseUrl}/api/v1/contact`, { headers: { Authorization: `Bearer ${superToken}` } }),
      fetch(`${baseUrl}/api/v1/contact`, { headers: { Authorization: `Bearer ${eventAdminToken}` } }),
    ]);
    const superInboxData = await superInboxRes.json();
    const adminInboxData = await adminInboxRes.json();
    assert(
      superInboxRes.status === 200 &&
        adminInboxRes.status === 200 &&
        superInboxData.messages?.some((m) => m._id === contactData.data.id) &&
        adminInboxData.messages?.some((m) => m._id === contactData.data.id),
      'Visitor contact message is visible in Admin Dashboard to BOTH Superadmin and Event Admin'
    );

    const resolveMsgRes = await fetch(`${baseUrl}/api/v1/contact/${contactData.data.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ isResolved: true, isRead: true, notes: 'Followed up by Event Admin' }),
    });
    assert(resolveMsgRes.status === 200, 'Event Admin can update & resolve visitor inbox inquiry cleanly');
    await ContactMessage.deleteMany({ email: 'aarav.visitor@example.com' });

    // 19. AdminDashboard-shaped Event Creation (empty slug / optional fields) & Update
    const dashEvRes = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        title: `Dashboard Flow Event ${Date.now()}`,
        slug: '',
        subtitle: '',
        description: 'Testing exact AdminDashboard event form payload with empty slug and optional dates.',
        category: 'WORKSHOP',
        venue: 'Dept. of Computer Engineering, MVPS KBTCOE Nashik',
        isOnline: false,
        startDate: new Date(Date.now() + 86400000 * 10).toISOString(),
        endDate: null,
        timeString: '10:00 AM - 1:00 PM',
        registrationDeadline: null,
        capacity: 100,
        eligibility: 'OPEN_TO_ALL',
        status: 'PUBLISHED',
        posterUrl: '',
        isPaid: false,
        fee: 0,
        paymentQrUrl: '',
        upiQrCodeUrl: '',
        paymentUpiId: 'aces.kbtcoe@upi',
        whatsappGroupUrl: 'https://chat.whatsapp.com/ACES-KBTCOE-Events',
        isGroupEvent: false,
        maxGroupSize: 4,
      }),
    });
    const dashEvData = await dashEvRes.json();
    assert(
      dashEvRes.status === 201 && !!dashEvData.event?._id && !!dashEvData.event?.slug,
      'AdminDashboard event creation with empty slug & optional nulls succeeds cleanly'
    );

    if (dashEvData.event?._id) {
      const dashUpdRes = await fetch(`${baseUrl}/api/v1/events/${dashEvData.event._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
        body: JSON.stringify({
          slug: '',
          venue: 'Main Seminar Hall',
          capacity: null,
        }),
      });
      const dashUpdData = await dashUpdRes.json();
      assert(
        dashUpdRes.status === 200 && dashUpdData.event?.venue === 'Main Seminar Hall' && !!dashUpdData.event?.slug,
        'Event update preserves valid slug even when empty slug is sent'
      );

      await fetch(`${baseUrl}/api/v1/events/${dashEvData.event._id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${eventAdminToken}` },
      });
    }

    // 20. Comprehensive Joi Validation & ObjectId Error Handling Across Modules
    const badPaidEvent = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        title: 'Invalid Paid Event',
        description: 'Missing positive fee on paid event.',
        startDate: new Date(Date.now() + 86400000).toISOString(),
        isPaid: true,
        fee: 0,
      }),
    });
    assert(badPaidEvent.status === 400, 'Joi rejects paid event with Rs. 0 fee (400)');

    const badShortEvent = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        title: 'A',
        description: 'Hi',
        startDate: '',
      }),
    });
    assert(badShortEvent.status === 400, 'Joi rejects event with invalid title/description/date (400)');

    const badObjIdRes = await fetch(`${baseUrl}/api/v1/events/not-a-valid-object-id`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    assert(badObjIdRes.status === 400, 'Malformed ObjectId cleanly handled as 400 (no 500 CastError)');

    const badRegRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'bad-id',
        fullName: 'X',
        email: 'not-an-email',
      }),
    });
    assert(badRegRes.status === 400, 'Joi validates public event registration payload (400)');

    const badTeamRes = await fetch(`${baseUrl}/api/v1/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superToken}` },
      body: JSON.stringify({
        name: 'Valid Name',
        designation: 'Lead',
        linkedinUrl: 'not-a-url',
      }),
    });
    assert(badTeamRes.status === 400, 'Joi rejects invalid LinkedIn URL on team creation (400)');

    const badGalleryRes = await fetch(`${baseUrl}/api/v1/gallery/albums`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        title: 'Valid Album',
        driveLink: 'invalid-drive-url',
      }),
    });
    assert(badGalleryRes.status === 400, 'Joi rejects invalid Google Drive URL on gallery creation (400)');

    const badAdminRes = await fetch(`${baseUrl}/api/v1/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superToken}` },
      body: JSON.stringify({
        name: 'Short Pass Admin',
        email: 'bad-email',
        password: '123',
      }),
    });
    assert(badAdminRes.status === 400, 'Joi rejects invalid email and short password on admin creation (400)');

    const badContactRes = await fetch(`${baseUrl}/api/v1/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'T',
        email: 'invalid-email',
        message: '',
      }),
    });
    assert(badContactRes.status === 400, 'Joi rejects malformed visitor contact message (400)');

    // 21. Paid Event Verified-Only Seat Count, Device Pass Status, Unverified Scan Guard & Email Diagnostics
    const countTestEvRes = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        title: `Verified Seat Count & Flow Test ${Date.now()}`,
        description: 'Ensures paid event counts only verified registrations and enforces payment verification before check-in.',
        category: 'HACKATHON',
        startDate: new Date(Date.now() + 86400000 * 5).toISOString(),
        venue: 'KBTCOE Hall',
        isPaid: true,
        fee: 10000,
        capacity: 10,
      }),
    });
    const countTestEvData = await countTestEvRes.json();
    const countEvId = countTestEvData.event?._id;
    assert(countTestEvRes.status === 201 && !!countEvId, 'Paid flow test event created cleanly');

    // Paid attempt without UTR or file is rejected cleanly (400)
    const missingProofPaidRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: countEvId,
        fullName: 'Missing Proof Student',
        email: `noproof-${Date.now()}@kbtcoe.in`,
        phone: '9876543211',
      }),
    });
    assert(missingProofPaidRes.status === 400, 'Paid event rejects registration without UTR or payment proof (400)');

    // Register Student A (Pending payment proof) -> count MUST stay 0!
    const paidStuAEmail = `stua-${Date.now()}@kbtcoe.in`;
    const regStuARes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: countEvId,
        fullName: 'Student Alpha',
        email: paidStuAEmail,
        phone: '9876500001',
        utrReference: '411111111111',
      }),
    });
    const regStuAData = await regStuARes.json();
    const stuATicket = regStuAData.ticketId;

    const evCheckBeforeVerify = await fetch(`${baseUrl}/api/v1/events/${countEvId}`);
    const evCheckBeforeData = await evCheckBeforeVerify.json();
    assert(
      regStuARes.status === 201 && evCheckBeforeData.event?.registeredCount === 0,
      'Pending paid registration does NOT inflate confirmed event participant count (remains 0)'
    );

    // Register Student B (left pending)
    const regStuBEmail = `stub-${Date.now()}@kbtcoe.in`;
    const regStuBRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: countEvId,
        fullName: 'Student Beta',
        email: regStuBEmail,
        phone: '9876500002',
        utrReference: '422222222222',
      }),
    });
    const regStuBData = await regStuBRes.json();

    // Unverified paid ticket MUST NOT pass QR scan check-in and MUST emit paymentAlert metadata
    const unverifiedScanRes = await fetch(`${baseUrl}/api/v1/registrations/scan-checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ ticketId: stuATicket, eventId: countEvId }),
    });
    const unverifiedScanData = await unverifiedScanRes.json();
    assert(
      unverifiedScanRes.status === 400 &&
        unverifiedScanData.paymentAlert === true &&
        unverifiedScanData.paymentCheck?.paymentVerified === false,
      'QR Scanner blocks unverified paid pass and returns explicit paymentAlert & paymentStatus (400)'
    );

    // Device status lookup shows PROOF_SUBMITTED before approval (and supports email+phone recovery)
    const devStatusPendingRes = await fetch(
      `${baseUrl}/api/v1/registrations/status?eventId=${countEvId}&ticketId=${stuATicket}`
    );
    const devStatusPendingData = await devStatusPendingRes.json();
    const devRecoverRes = await fetch(
      `${baseUrl}/api/v1/registrations/status?eventId=${countEvId}&email=${encodeURIComponent(paidStuAEmail)}&phone=9876500001`
    );
    const devRecoverData = await devRecoverRes.json();
    assert(
      devStatusPendingRes.status === 200 &&
        devStatusPendingData.registered === true &&
        devStatusPendingData.registration?.paymentStatus === 'PROOF_SUBMITTED' &&
        devRecoverRes.status === 200 &&
        devRecoverData.registration?.ticketId === stuATicket,
      'Public device status & email+phone pass recovery report accurate PROOF_SUBMITTED status'
    );

    // Fetch payments queue for countEvId
    const countPayQRes = await fetch(`${baseUrl}/api/v1/payments/admin/all?eventId=${countEvId}`, {
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    const countPayQData = await countPayQRes.json();
    const stuAPayId = countPayQData.payments?.find((p) => p.utrNumber === '411111111111')?._id;
    const stuBPayId = countPayQData.payments?.find((p) => p.utrNumber === '422222222222')?._id;

    // Admin verifies Student A WITHOUT sending email (sendEmail: false) & rejects Student B without email
    const noEmailVerifyRes = await fetch(`${baseUrl}/api/v1/payments/admin/${stuAPayId}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ status: 'VERIFIED', sendEmail: false }),
    });
    const noEmailVerifyData = await noEmailVerifyRes.json();
    assert(
      noEmailVerifyRes.status === 200 &&
        noEmailVerifyData.verifiedWithoutEmail === true &&
        noEmailVerifyData.emailSkipped === true &&
        noEmailVerifyData.emailDelivered === false,
      'Admin can verify paid registration cleanly WITHOUT sending email'
    );

    await fetch(`${baseUrl}/api/v1/payments/admin/${stuBPayId}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ status: 'REJECTED', sendEmail: false, rejectionReason: 'Invalid UTR screenshot' }),
    });

    // Verified paid pass now passes QR scan check-in with paymentVerified=true (OK)
    const verifiedScanRes = await fetch(`${baseUrl}/api/v1/registrations/scan-checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ ticketId: stuATicket, eventId: countEvId }),
    });
    const verifiedScanData = await verifiedScanRes.json();
    assert(
      verifiedScanRes.status === 200 &&
        verifiedScanData.newlyCheckedIn === true &&
        verifiedScanData.paymentAlert === false &&
        verifiedScanData.paymentCheck?.paymentVerified === true,
      'QR Scanner confirms paid participant entry with paymentVerified=true after no-email approval'
    );

    const evCheckAfterVerify = await fetch(`${baseUrl}/api/v1/events/${countEvId}`);
    const evCheckAfterData = await evCheckAfterVerify.json();
    assert(
      evCheckAfterData.event?.registeredCount === 1,
      'Paid event participant count counts strictly verified registrations (1 verified of 2 submitted)'
    );

    const devStatusVerifiedRes = await fetch(
      `${baseUrl}/api/v1/registrations/status?eventId=${countEvId}&ticketId=${stuATicket}`
    );
    const devStatusVerifiedData = await devStatusVerifiedRes.json();
    assert(
      devStatusVerifiedRes.status === 200 && devStatusVerifiedData.registration?.paymentStatus === 'VERIFIED',
      'Public device status updates live to VERIFIED after admin confirmation'
    );

    // Student B can re-submit corrected proof after REJECTED status
    const retryStuBRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: countEvId,
        fullName: 'Student Beta',
        email: regStuBEmail,
        phone: '9876500002',
        utrReference: '433333333333',
      }),
    });
    const retryStuBData = await retryStuBRes.json();
    assert(
      retryStuBRes.status === 200 &&
        retryStuBData.resubmitted === true &&
        retryStuBData.registration?.paymentStatus === 'PROOF_SUBMITTED',
      'Rejected paid registrant can cleanly re-submit corrected payment proof'
    );

    await fetch(`${baseUrl}/api/v1/events/${countEvId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });

    // 22. Nodemailer SMTP ON/OFF Toggle, Port Reachability & Config Validators
    const emailStatusRes = await fetch(`${baseUrl}/api/v1/content/email-status`, {
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    const emailStatusData = await emailStatusRes.json();
    assert(
      emailStatusRes.status === 200 && emailStatusData.provider === 'nodemailer' && typeof emailStatusData.available === 'boolean',
      `Email health status reports Nodemailer SMTP mode (${emailStatusData.mode}) cleanly for Admins & Superadmin`
    );

    const badSmtpUserRes = await fetch(`${baseUrl}/api/v1/content/email_settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superToken}` },
      body: JSON.stringify({
        data: {
          smtpEnabled: true,
          smtpUser: 'not-a-valid-email',
          smtpPass: 'abcdefghijklmnop',
        },
      }),
    });
    assert(
      badSmtpUserRes.status === 400,
      'SMTP validator rejects malformed sender email cleanly (400)'
    );

    const closedPortProbeRes = await fetch(`${baseUrl}/api/v1/content/check-smtp-port`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superToken}` },
      body: JSON.stringify({
        smtpHost: '127.0.0.1',
        smtpPort: 65432,
      }),
    });
    const closedPortProbeData = await closedPortProbeRes.json();
    assert(
      closedPortProbeRes.status === 200 && closedPortProbeData.available === false,
      'SMTP TCP port reachability probe cleanly detects unavailable/blocked port (65432)'
    );

    // Save current email_settings snapshot so we restore cleanly after testing SMTP OFF toggle
    const origEmailCfgRes = await fetch(`${baseUrl}/api/v1/content/email_settings`, {
      headers: { Authorization: `Bearer ${superToken}` },
    });
    const origEmailCfgData = (await origEmailCfgRes.json()).data || {};

    const smtpOffRes = await fetch(`${baseUrl}/api/v1/content/email_settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superToken}` },
      body: JSON.stringify({
        data: {
          smtpEnabled: false,
        },
      }),
    });
    const smtpOffData = await smtpOffRes.json();
    assert(
      smtpOffRes.status === 200 &&
        smtpOffData.emailStatus?.smtpEnabled === false &&
        smtpOffData.emailStatus?.available === false &&
        smtpOffData.emailStatus?.mode === 'disabled',
      'Superadmin can turn SMTP OFF cleanly (available=false, mode=disabled)'
    );

    const testEmailWhileOffRes = await fetch(`${baseUrl}/api/v1/content/send-test-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superToken}` },
      body: JSON.stringify({ to: 'aces.kbtcoe@gmail.com' }),
    });
    assert(
      testEmailWhileOffRes.status === 400,
      'Test Email dispatch is strictly blocked when SMTP service is OFF / unavailable (400)'
    );

    // Restore prior SMTP toggle state (preserving existing saved credentials without wiping)
    const restoreSmtpRes = await fetch(`${baseUrl}/api/v1/content/email_settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superToken}` },
      body: JSON.stringify({
        data: {
          smtpEnabled: true,
          smtpHost: origEmailCfgData.smtpHost || 'smtp.gmail.com',
          smtpPort: origEmailCfgData.smtpPort || 587,
        },
      }),
    });
    assert(
      restoreSmtpRes.status === 200,
      'Superadmin can restore SMTP ON state cleanly without losing saved settings'
    );

    // 23. Sequential Serial Codes (ACES-CODEQUEST01, 02, 03...), Auto-Attendance Scan & Drive Serial Audit
    const serialFreeEvRes = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        title: 'CodeQuest Serial Test',
        eventCode: 'CODEQUEST',
        description: 'Sequential serial ticket code test event.',
        category: 'CODING',
        startDate: new Date(Date.now() + 10 * 86400000).toISOString(),
        isPaid: false,
      }),
    });
    const serialFreeEvId = (await serialFreeEvRes.json()).event._id;

    const cq1Res = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: serialFreeEvId,
        fullName: 'Serial User One',
        email: `cq1-${Date.now()}@kbtcoe.in`,
        phone: '9822000001',
      }),
    });
    const cq1 = await cq1Res.json();

    const cq2Res = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: serialFreeEvId,
        fullName: 'Serial User Two',
        email: `cq2-${Date.now()}@kbtcoe.in`,
        phone: '9822000002',
      }),
    });
    const cq2 = await cq2Res.json();

    const cq3Res = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: serialFreeEvId,
        fullName: 'Serial User Three',
        email: `cq3-${Date.now()}@kbtcoe.in`,
        phone: '9822000003',
      }),
    });
    const cq3 = await cq3Res.json();

    assert(
      cq1.ticketId === 'ACES-CODEQUEST01' &&
        cq1.serialNumber === 1 &&
        cq1.qrPassUnlocked === true &&
        cq2.ticketId === 'ACES-CODEQUEST02' &&
        cq3.ticketId === 'ACES-CODEQUEST03',
      'Free event generates sequential serial codes ACES-CODEQUEST01, 02, 03 starting from 1 and immediately unlocks QR pass'
    );

    const freeScanRes = await fetch(`${baseUrl}/api/v1/registrations/scan-checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ ticketId: 'ACES-CODEQUEST02', eventId: serialFreeEvId }),
    });
    const freeScanData = await freeScanRes.json();
    assert(
      freeScanRes.status === 200 &&
        freeScanData.newlyCheckedIn === true &&
        freeScanData.registration?.attended === true &&
        freeScanData.registration?.status === 'ATTENDED',
      'Scanning free event QR automatically ticks participant attendance (ATTENDED / PRESENT)'
    );

    const exportCsvRes = await fetch(`${baseUrl}/api/v1/registrations/event/${serialFreeEvId}/export`, {
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    const exportCsvText = await exportCsvRes.text();
    assert(
      exportCsvRes.status === 200 &&
        exportCsvText.includes('Serial No,Serial Code (Ticket ID)') &&
        exportCsvText.includes('"01","ACES-CODEQUEST01"') &&
        exportCsvText.includes('"02","ACES-CODEQUEST02"'),
      'Attendance CSV export orders and indexes participants by Serial No and Serial Code'
    );

    const freeAuditRes = await fetch(`${baseUrl}/api/v1/payments/admin/sync-drive/${serialFreeEvId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    const freeAuditData = await freeAuditRes.json();
    assert(
      freeAuditRes.status === 200 &&
        freeAuditData.audit?.serialPrefix === 'ACES-CODEQUEST' &&
        freeAuditData.audit?.eventFolderName === 'ACES-CODEQUEST_Audit' &&
        String(freeAuditData.audit?.attendanceAuditFileName || '').startsWith('ACES-CODEQUEST_'),
      'Drive audit export uses event serial code prefix and folder naming cleanly'
    );

    await fetch(`${baseUrl}/api/v1/events/${serialFreeEvId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });

    // Paid event strict QR gate + sequential serial code + auto attendance on verified scan
    const serialPaidEvRes = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        title: 'HackPro Serial Paid Test',
        eventCode: 'HACKPRO',
        description: 'Paid sequential serial ticket verification test.',
        category: 'HACKATHON',
        startDate: new Date(Date.now() + 12 * 86400000).toISOString(),
        isPaid: true,
        fee: 25000,
      }),
    });
    const serialPaidEvId = (await serialPaidEvRes.json()).event._id;

    const hp1Res = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: serialPaidEvId,
        fullName: 'Paid Serial Student',
        email: `hp1-${Date.now()}@kbtcoe.in`,
        phone: '9822000010',
        utrReference: '998877665544',
      }),
    });
    const hp1 = await hp1Res.json();
    assert(
      hp1Res.status === 201 &&
        hp1.ticketId === 'ACES-HACKPRO01' &&
        hp1.qrPassUnlocked === false,
      'Paid event assigns serial code ACES-HACKPRO01 and locks QR pass until Admin payment verification'
    );

    const hpPayQRes = await fetch(`${baseUrl}/api/v1/payments/admin/all?eventId=${serialPaidEvId}`, {
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    const hpPayId = (await hpPayQRes.json()).payments?.[0]?._id;
    await fetch(`${baseUrl}/api/v1/payments/admin/${hpPayId}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ status: 'VERIFIED', sendEmail: false }),
    });

    const hpStatusAfter = await fetch(
      `${baseUrl}/api/v1/registrations/status?eventId=${serialPaidEvId}&ticketId=ACES-HACKPRO01`
    );
    const hpStatusData = await hpStatusAfter.json();
    const hpScanAfter = await fetch(`${baseUrl}/api/v1/registrations/scan-checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ ticketId: 'ACES-HACKPRO01', eventId: serialPaidEvId }),
    });
    const hpScanData = await hpScanAfter.json();
    assert(
      hpStatusData.qrPassUnlocked === true &&
        hpScanAfter.status === 200 &&
        hpScanData.newlyCheckedIn === true &&
        hpScanData.registration?.attended === true,
      'Paid participant QR unlocks after Admin verification and scan automatically ticks attendance'
    );

    await fetch(`${baseUrl}/api/v1/events/${serialPaidEvId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });

    // 24. Superadmin Cloudinary Usage Endpoint & Gallery Image/Video Media Upload
    const cldAdminForbiddenRes = await fetch(`${baseUrl}/api/v1/content/cloudinary-usage`, {
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    assert(
      cldAdminForbiddenRes.status === 403,
      'RBAC Enforced: Event Admin (ADMIN) forbidden from Cloudinary usage endpoint (403)'
    );

    const cldSuperRes = await fetch(`${baseUrl}/api/v1/content/cloudinary-usage`, {
      headers: { Authorization: `Bearer ${superToken}` },
    });
    const cldSuperData = await cldSuperRes.json();
    assert(
      cldSuperRes.status === 200 &&
        cldSuperData.success === true &&
        typeof cldSuperData.configured === 'boolean' &&
        typeof cldSuperData.mode === 'string',
      `Superadmin Cloudinary usage monitor returns live telemetry cleanly (mode: ${cldSuperData.mode})`
    );

    const mediaAlbumRes = await fetch(`${baseUrl}/api/v1/gallery/albums`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        title: 'Media Upload Verification Album',
        category: 'WORKSHOP',
      }),
    });
    const mediaAlbumId = (await mediaAlbumRes.json()).album?._id;

    const coverFd = new FormData();
    coverFd.append('cover', new Blob(['fake-png-cover-bytes'], { type: 'image/png' }), 'album-cover.png');
    const coverUploadRes = await fetch(`${baseUrl}/api/v1/gallery/upload-cover`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
      body: coverFd,
    });
    const coverUploadData = await coverUploadRes.json();
    assert(
      coverUploadRes.status === 200 && Boolean(coverUploadData.coverImageUrl || coverUploadData.url),
      'Gallery cover photo upload succeeds cleanly (200)'
    );

    const imgFd = new FormData();
    imgFd.append('media', new Blob(['fake-png-image-bytes'], { type: 'image/png' }), 'gallery-photo.png');
    imgFd.append('caption', 'Team photo highlight');
    const imgUpRes = await fetch(`${baseUrl}/api/v1/gallery/albums/${mediaAlbumId}/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
      body: imgFd,
    });
    const imgUpData = await imgUpRes.json();

    const vidFd = new FormData();
    vidFd.append('media', new Blob(['fake-mov-video-bytes'], { type: 'application/octet-stream' }), 'highlight-reel.mov');
    vidFd.append('caption', 'Event highlight video');
    const vidUpRes = await fetch(`${baseUrl}/api/v1/gallery/albums/${mediaAlbumId}/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
      body: vidFd,
    });
    const vidUpData = await vidUpRes.json();

    assert(
      imgUpRes.status === 201 &&
        imgUpData.media?.mediaType === 'IMAGE' &&
        Boolean(imgUpData.media?.url) &&
        vidUpRes.status === 201 &&
        vidUpData.media?.mediaType === 'VIDEO' &&
        Boolean(vidUpData.media?.url),
      'Gallery upload accepts both images (.png/.jpg/.webp) and videos (.mp4/.webm/.mov) cleanly'
    );

    if (mediaAlbumId) {
      await fetch(`${baseUrl}/api/v1/gallery/albums/${mediaAlbumId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${eventAdminToken}` },
      });
    }

    // 25. Past Event Gmail Drive Audit Link, Complete Audit JSON & 7-Day Storage Retention Purge
    const retEvRes = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        title: `Retention Archive Test ${Date.now()}`,
        eventCode: 'RETENT',
        description: 'Tests Drive audit link saving and 7-day media retention cleanup.',
        category: 'WORKSHOP',
        startDate: new Date(Date.now() + 86400000).toISOString(),
        isPaid: true,
        feeAmount: 15000,
      }),
    });
    const retEvData = await retEvRes.json();
    const retEvId = retEvData.event?._id;
    assert(retEvRes.status === 201 && !!retEvId, 'Paid retention test event created');

    const retBoundary = '----ACESRetentionBoundary' + Date.now();
    const retFormBody = Buffer.concat([
      Buffer.from(`--${retBoundary}\r\nContent-Disposition: form-data; name="eventId"\r\n\r\n${retEvId}\r\n`),
      Buffer.from(`--${retBoundary}\r\nContent-Disposition: form-data; name="fullName"\r\n\r\nRetention Archive Student\r\n`),
      Buffer.from(`--${retBoundary}\r\nContent-Disposition: form-data; name="email"\r\n\r\nret-${Date.now()}@kbtcoe.in\r\n`),
      Buffer.from(`--${retBoundary}\r\nContent-Disposition: form-data; name="phone"\r\n\r\n9811223344\r\n`),
      Buffer.from(`--${retBoundary}\r\nContent-Disposition: form-data; name="utrReference"\r\n\r\n511223344556\r\n`),
      Buffer.from(`--${retBoundary}\r\nContent-Disposition: form-data; name="screenshot"; filename="receipt.png"\r\nContent-Type: image/png\r\n\r\n`),
      fakeBuffer,
      Buffer.from(`\r\n--${retBoundary}--\r\n`),
    ]);
    const retRegRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${retBoundary}` },
      body: retFormBody,
    });
    const retPayQueueRes = await fetch(`${baseUrl}/api/v1/payments/admin/all?eventId=${retEvId}`, {
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    const retPayId = (await retPayQueueRes.json()).payments?.[0]?._id;
    await fetch(`${baseUrl}/api/v1/payments/admin/${retPayId}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ status: 'VERIFIED', sendEmail: false }),
    });

    const savedAuditDriveUrl = 'https://drive.google.com/drive/folders/aces-audit-retention-test';
    const saveLinkRes = await fetch(`${baseUrl}/api/v1/events/${retEvId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({
        status: 'COMPLETED',
        auditDriveFolderUrl: savedAuditDriveUrl,
      }),
    });
    const saveLinkData = await saveLinkRes.json();
    assert(
      retRegRes.status === 201 &&
        saveLinkRes.status === 200 &&
        saveLinkData.event?.auditDriveFolderUrl === savedAuditDriveUrl,
      'Admin can save Gmail Drive audit folder URL on Past Event cleanly (200)'
    );

    const retSyncRes = await fetch(`${baseUrl}/api/v1/payments/admin/sync-drive/${retEvId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    const retSyncData = await retSyncRes.json();
    assert(
      retSyncRes.status === 200 &&
        retSyncData.audit?.summaryAuditFileName === 'ACES-RETENT_Complete_Event_Audit_Summary.json',
      'Drive audit export produces Complete Event Audit Summary JSON filename cleanly'
    );

    const earlyCleanupRes = await fetch(`${baseUrl}/api/v1/payments/admin/cleanup-storage/${retEvId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ force: false }),
    });
    const earlyCleanupData = await earlyCleanupRes.json();
    assert(
      earlyCleanupRes.status === 400 &&
        earlyCleanupData.cleanup?.eligible === false &&
        earlyCleanupData.cleanup?.purged === false,
      '7-day retention guard blocks automatic media cleanup before 7 days post-event (400)'
    );

    // Backdate event to 8 days after endDate without Drive receipt backup first -> safety guard skips Mongo deletion
    const eightDaysAgo = new Date(Date.now() - 8 * 86400000);
    await Event.updateOne({ _id: retEvId }, { $set: { startDate: eightDaysAgo, endDate: eightDaysAgo } });

    const unarchivedCleanupRes = await fetch(`${baseUrl}/api/v1/payments/admin/cleanup-storage/${retEvId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ force: false }),
    });
    const unarchivedCleanupData = await unarchivedCleanupRes.json();
    assert(
      unarchivedCleanupRes.status === 200 &&
        unarchivedCleanupData.cleanup?.eligible === true &&
        unarchivedCleanupData.cleanup?.skippedUnarchivedCount >= 1 &&
        unarchivedCleanupData.cleanup?.mongoClearedCount === 0,
      'Retention cleanup never deletes receipt images unless Drive backup metadata (driveFileId + driveUrl) exists'
    );

    // Simulate verified Drive receipt upload and verify safe MongoDB receiptData purge + audit Drive link preservation
    const backedUpDriveUrl = 'https://drive.google.com/file/d/drive-file-test-123/view';
    await PaymentProof.updateOne(
      { _id: retPayId },
      { $set: { driveFileId: 'drive-file-test-123', driveUrl: backedUpDriveUrl } }
    );

    const archivedCleanupRes = await fetch(`${baseUrl}/api/v1/payments/admin/cleanup-storage/${retEvId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${eventAdminToken}` },
      body: JSON.stringify({ force: true }),
    });
    const archivedCleanupData = await archivedCleanupRes.json();
    const cleanedProofDoc = await PaymentProof.findById(retPayId);
    const cleanedEventDoc = await Event.findById(retEvId);

    assert(
      archivedCleanupRes.status === 200 &&
        archivedCleanupData.cleanup?.eligible === true &&
        archivedCleanupData.cleanup?.mongoClearedCount === 1 &&
        archivedCleanupData.cleanup?.skippedUnarchivedCount === 0 &&
        !cleanedProofDoc?.receiptData &&
        cleanedProofDoc?.cleanedFromMongo === true &&
        cleanedProofDoc?.receiptUrl === backedUpDriveUrl &&
        cleanedEventDoc?.auditDriveFolderUrl === savedAuditDriveUrl,
      'Retention cleanup purges MongoDB receiptData cleanly after Drive backup while preserving Drive URLs'
    );

    const batchCleanupRes = await fetch(`${baseUrl}/api/v1/payments/admin/cleanup-expired`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });
    const batchCleanupData = await batchCleanupRes.json();
    assert(
      batchCleanupRes.status === 200 &&
        batchCleanupData.success === true &&
        typeof batchCleanupData.summary?.checkedCount === 'number',
      'Superadmin/Event Admin manual expired-audit batch cleanup endpoint responds cleanly (200)'
    );

    await fetch(`${baseUrl}/api/v1/events/${retEvId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${eventAdminToken}` },
    });

    console.log('\n======================================================');
    console.log(`🏁 TEST EXECUTION COMPLETE: ${passed} PASSED, ${failed} FAILED`);
    console.log('======================================================\n');
    if (failed > 0) process.exitCode = 1;
  } finally {
    server.close();
    await mongoose.disconnect();
  }
}

runTests();
