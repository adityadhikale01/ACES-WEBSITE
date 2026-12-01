import { Suspense, lazy, useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Calendar,
  Archive,
  Users,
  Image as ImageIcon,
  Settings,
  RefreshCw,
  ShieldCheck,
  ExternalLink,
  LogOut,
  AlertCircle,
  CheckCircle2,
  X,
  MessageSquare,
} from "lucide-react";
import { useAuth } from "../../auth/authContext.jsx";
import { api } from "../../services/api.js";
import { formatLocalDateTimeInput } from "../../utils/formValidation.js";
import RouteLoadingFallback from "../../components/Layout/RouteLoadingFallback.jsx";

import EventsDeskView from "./components/EventsDeskView.jsx";

const TeamHierarchyTab = lazy(() => import("./components/TeamHierarchyTab.jsx"));
const EventGalleryTab = lazy(() => import("./components/EventGalleryTab.jsx"));
const WebsiteContentsTab = lazy(() => import("./components/WebsiteContentsTab.jsx"));
const ContactMessagesTab = lazy(() => import("./components/ContactMessagesTab.jsx"));
const EventFormModal = lazy(() => import("./components/EventFormModal.jsx"));
const QrScannerModal = lazy(() => import("./components/QrScannerModal.jsx"));
const PaymentInspectModal = lazy(() => import("./components/PaymentInspectModal.jsx"));

const DEFAULT_EVENT_FORM = {
  title: "",
  slug: "",
  eventCode: "",
  subtitle: "",
  description: "",
  category: "WORKSHOP",
  venue: "Dept. of Computer Engineering, MVPS KBTCOE Nashik",
  isOnline: false,
  startDate: "",
  endDate: "",
  timeString: "10:00 AM - 1:00 PM",
  registrationDeadline: "",
  capacity: 100,
  eligibility: "OPEN_TO_ALL",
  status: "PUBLISHED",
  posterUrl: "",
  isFeatured: false,
  isPaid: false,
  feeInRupees: 0,
  paymentQrUrl: "",
  upiQrCodeUrl: "",
  paymentUpiId: "aces.kbtcoe@upi",
  whatsappGroupUrl: "https://chat.whatsapp.com/ACES-KBTCOE-Events",
  isGroupEvent: false,
  maxGroupSize: 4,
};

export const AdminDashboard = () => {
  const { user, isAuthenticated, isAdmin, isSuperAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const tabDefinitions = [
    {
      id: "live_events",
      label: "Live Events Desk",
      icon: Calendar,
      roles: ["SUPER_ADMIN", "ADMIN"],
    },
    {
      id: "past_events",
      label: "Past Events",
      icon: Archive,
      roles: ["SUPER_ADMIN", "ADMIN"],
    },
    {
      id: "team",
      label: "Team Hierarchy",
      icon: Users,
      roles: ["SUPER_ADMIN"],
    },
    {
      id: "gallery",
      label: "Event Gallery",
      icon: ImageIcon,
      roles: ["SUPER_ADMIN", "ADMIN"],
    },
    {
      id: "messages",
      label: "Messages / Inbox",
      icon: MessageSquare,
      roles: ["SUPER_ADMIN", "ADMIN"],
    },
    {
      id: "website_contents",
      label: "Website Contents",
      icon: Settings,
      roles: ["SUPER_ADMIN"],
    },
  ];

  const userRole = user?.role || "ADMIN";
  const accessibleTabs = tabDefinitions.filter((t) => t.roles.includes(userRole));
  const [activeTab, setActiveTab] = useState("live_events");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [events, setEvents] = useState([]);
  const [payments, setPayments] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [messages, setMessages] = useState([]);
  const [teamList, setTeamList] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [emailStatus, setEmailStatus] = useState(null);
  const [branding, setBranding] = useState({
    clubName: "ACES KBTCOE",
    fullName: "Association of Computer Engineering Students'",
    tagline: "Where Ideas Meet Innovation.",
    academicYear: "2026 - 27",
    department: "Department of Computer Engineering",
    college: "MVPS's K.B.T. College of Engineering, Nashik",
    logoUrl: "/assets/aces-logo.jpeg",
    groupPhotoUrl: "/assets/aces-team.jpg",
    contactEmail: "aces.kbtcoe@gmail.com",
    presidentEmail: "aces.kbtcoe@gmail.com",
    contactPhone: "+91 253 2571439",
    officeAddress:
      "ACES Cabin, Department of Computer Engineering, MVPS's KBTCOE, Gangapur Road, Nashik - 422013",
    workingHours: "Mon - Fri: 9:30 AM to 5:00 PM | Sat: 9:30 AM to 1:30 PM",
  });
  const [emailSettings, setEmailSettings] = useState({
    smtpEnabled: true,
    smtpHost: "smtp.gmail.com",
    smtpPort: 587,
    smtpUser: "",
    smtpPass: "",
    emailFrom: "",
    replyTo: "aces.kbtcoe@gmail.com",
    driveOwnerEmail: "aces.kbtcoe@gmail.com",
    googleDriveScriptUrl: "",
    googleDriveFolderId: "",
    googleDriveWebhookSecret: "",
  });
  const [driveStatus, setDriveStatus] = useState({
    configured: false,
    mode: "none",
    gmailAccount: "aces.kbtcoe@gmail.com",
  });

  // Event Operations Desk states
  const [selectedEventForDesk, setSelectedEventForDesk] = useState(null);
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState(null);
  const [eventForm, setEventForm] = useState(DEFAULT_EVENT_FORM);

  // Modals
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannerActivated, setScannerActivated] = useState(false);
  const [scannerEventId, setScannerEventId] = useState("ALL");
  const [attendeesRefreshKey, setAttendeesRefreshKey] = useState(0);
  const [inspectingPayment, setInspectingPayment] = useState(null);
  const [galleryPrefillEvent, setGalleryPrefillEvent] = useState(null);
  const [dashboardError, setDashboardError] = useState("");
  const [dashboardSuccess, setDashboardSuccess] = useState("");

  const loadAllAdminData = async () => {
    try {
      setRefreshing(true);
      const isSuper = userRole === "SUPER_ADMIN";

      const [evRes, payRes, albRes, msgRes, emailStatusRes, teamRes, brandRes, emailRes, userRes] = await Promise.all([
        api.events.getAll({ status: "ALL" }).catch(() => ({ success: false })),
        api.payments.getAdminQueue().catch(() => ({ success: false })),
        api.gallery.getAllAlbumsAdmin().catch(() => ({ success: false })),
        api.contact.getAll().catch(() => ({ success: false })),
        api.content.getEmailStatus().catch(() => ({ success: false })),
        isSuper ? api.team.getAllAdmin().catch(() => ({ success: false })) : Promise.resolve({ success: false }),
        isSuper ? api.content.get("branding").catch(() => ({ success: false })) : Promise.resolve({ success: false }),
        isSuper ? api.content.get("email_settings").catch(() => ({ success: false })) : Promise.resolve({ success: false }),
        isSuper ? api.admin.getUsers().catch(() => ({ success: false })) : Promise.resolve({ success: false }),
      ]);

      if (evRes.success && evRes.events) {
        setEvents(evRes.events);
        if (selectedEventForDesk) {
          const fresh = evRes.events.find((e) => e._id === selectedEventForDesk._id);
          if (fresh) setSelectedEventForDesk(fresh);
        }
      }
      if (payRes.success && (payRes.payments || payRes.submissions)) {
        setPayments(payRes.payments || payRes.submissions || []);
        if (payRes.driveAccountEmail || payRes.driveConfigured !== undefined) {
          setDriveStatus({
            configured: Boolean(payRes.driveConfigured),
            mode: payRes.driveMode || "none",
            gmailAccount: payRes.driveAccountEmail || "aces.kbtcoe@gmail.com",
          });
        }
      }
      if (albRes.success && albRes.albums) setAlbums(albRes.albums);
      if (msgRes.success && msgRes.messages) setMessages(msgRes.messages);
      if (emailStatusRes.success) setEmailStatus(emailStatusRes);
      if (teamRes.success) setTeamList(teamRes.members || teamRes.team?.all || []);
      if (brandRes.success && brandRes.data) setBranding((prev) => ({ ...prev, ...brandRes.data }));
      if (emailRes.success && emailRes.data) setEmailSettings((prev) => ({ ...prev, ...emailRes.data }));
      if (userRes.success && userRes.users) setUsersList(userRes.users);
    } catch (err) {
      console.error("Failed to load admin data:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    if (!isAdmin) {
      navigate("/");
      return;
    }
    loadAllAdminData();
  }, [isAuthenticated, isAdmin, userRole]);

  // Event CRUD Handlers
  const openCreateEvent = () => {
    setEditingEventId(null);
    setEventForm(DEFAULT_EVENT_FORM);
    setIsEventModalOpen(true);
  };

  const openEditEvent = (event) => {
    setEditingEventId(event._id);
    setEventForm({
      title: event.title || "",
      slug: event.slug || "",
      eventCode: event.eventCode || "",
      subtitle: event.subtitle || "",
      description: event.description || "",
      category: event.category || "WORKSHOP",
      venue: event.venue || "",
      isOnline: Boolean(event.isOnline),
      startDate: formatLocalDateTimeInput(event.startDate || event.eventDate),
      endDate: formatLocalDateTimeInput(event.endDate),
      timeString: event.timeString || "10:00 AM - 1:00 PM",
      registrationDeadline: formatLocalDateTimeInput(event.registrationDeadline),
      capacity: event.capacity ?? "",
      eligibility: event.eligibility || "OPEN_TO_ALL",
      status: event.status || "PUBLISHED",
      posterUrl: event.posterUrl || "",
      isFeatured: Boolean(event.isFeatured),
      isPaid: Boolean(event.isPaid),
      feeInRupees: event.fee ? event.fee / 100 : 0,
      paymentQrUrl: event.paymentQrUrl || event.upiQrCodeUrl || "",
      upiQrCodeUrl: event.paymentQrUrl || event.upiQrCodeUrl || "",
      paymentUpiId: event.paymentUpiId || event.upiId || "aces.kbtcoe@upi",
      whatsappGroupUrl: event.whatsappGroupUrl || event.whatsappLink || "https://chat.whatsapp.com/ACES-KBTCOE-Events",
      isGroupEvent: Boolean(event.isGroupEvent),
      maxGroupSize: event.maxGroupSize || 4,
    });
    setIsEventModalOpen(true);
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    setDashboardError("");
    setDashboardSuccess("");

    let startDateIso;
    if (eventForm.startDate) {
      const d = new Date(eventForm.startDate);
      if (!isNaN(d.getTime())) startDateIso = d.toISOString();
    }
    if (!startDateIso) {
      throw new Error("Please select a valid event start date & time.");
    }

    let registrationDeadlineIso = null;
    if (eventForm.registrationDeadline) {
      const d = new Date(eventForm.registrationDeadline);
      if (!isNaN(d.getTime())) registrationDeadlineIso = d.toISOString();
    }

    let endDateIso = null;
    if (eventForm.endDate) {
      const d = new Date(eventForm.endDate);
      if (!isNaN(d.getTime())) endDateIso = d.toISOString();
    }

    const parsedCapacity =
      eventForm.capacity === "" || eventForm.capacity === null || eventForm.capacity === undefined
        ? null
        : Number(eventForm.capacity);

    const payload = {
      title: eventForm.title.trim(),
      slug: eventForm.slug ? eventForm.slug.trim() : undefined,
      eventCode: eventForm.eventCode ? eventForm.eventCode.trim().toUpperCase() : undefined,
      subtitle: eventForm.subtitle?.trim() || "",
      description: eventForm.description.trim(),
      category: eventForm.category || "WORKSHOP",
      venue: eventForm.venue?.trim() || "Dept. of Computer Engineering, MVPS KBTCOE Nashik",
      isOnline: Boolean(eventForm.isOnline),
      startDate: startDateIso,
      eventDate: startDateIso,
      endDate: endDateIso,
      timeString: eventForm.timeString?.trim() || "10:00 AM - 4:00 PM",
      registrationDeadline: registrationDeadlineIso,
      capacity: parsedCapacity,
      eligibility: eventForm.eligibility || "OPEN_TO_ALL",
      status: eventForm.status || "PUBLISHED",
      posterUrl: eventForm.posterUrl || "",
      isFeatured: Boolean(eventForm.isFeatured),
      isPaid: Boolean(eventForm.isPaid),
      fee: eventForm.isPaid ? Math.round(Number(eventForm.feeInRupees || 0) * 100) : 0,
      paymentQrUrl: eventForm.paymentQrUrl || "",
      upiQrCodeUrl: eventForm.paymentQrUrl || "",
      paymentUpiId: eventForm.paymentUpiId?.trim() || "aces.kbtcoe@upi",
      upiId: eventForm.paymentUpiId?.trim() || "aces.kbtcoe@upi",
      whatsappGroupUrl:
        eventForm.whatsappGroupUrl?.trim() || "https://chat.whatsapp.com/ACES-KBTCOE-Events",
      whatsappLink:
        eventForm.whatsappGroupUrl?.trim() || "https://chat.whatsapp.com/ACES-KBTCOE-Events",
      isGroupEvent: Boolean(eventForm.isGroupEvent),
      maxGroupSize: Number(eventForm.maxGroupSize) || 4,
    };

    if (editingEventId) {
      await api.events.update(editingEventId, payload);
      setDashboardSuccess(`Event "${payload.title}" updated successfully.`);
    } else {
      await api.events.create(payload);
      setDashboardSuccess(`Event "${payload.title}" created and published cleanly.`);
    }

    setIsEventModalOpen(false);
    setEditingEventId(null);
    setEventForm(DEFAULT_EVENT_FORM);
    await loadAllAdminData();
  };

  const handleDeleteEvent = async (id) => {
    if (!window.confirm("Permanently delete this event and all associated registrations?")) return;
    setDashboardError("");
    setDashboardSuccess("");
    try {
      await api.events.delete(id);
      if (selectedEventForDesk?._id === id) setSelectedEventForDesk(null);
      setIsEventModalOpen(false);
      setDashboardSuccess("Event and associated registrations deleted successfully.");
      loadAllAdminData();
    } catch (err) {
      setDashboardError(err.message || "Delete failed");
    }
  };

  const handleToggleEventStatus = async (ev, newStatus) => {
    setDashboardError("");
    setDashboardSuccess("");
    try {
      const res = await api.events.update(ev._id, { status: newStatus });
      const updatedEvent = res?.event || { ...ev, status: newStatus };
      if (selectedEventForDesk?._id === ev._id) {
        setSelectedEventForDesk(updatedEvent);
      }
      setDashboardSuccess(`Event "${ev.title}" marked as ${newStatus}.`);
      loadAllAdminData();
    } catch (err) {
      setDashboardError(err.message || "Failed to update status");
    }
  };

  // Segregated counts for badges
  const now = new Date();
  const isPastFn = (ev) =>
    new Date(ev.startDate || ev.eventDate) < now || ev.status === "COMPLETED" || ev.status === "CLOSED";
  const liveCount = events.filter((e) => !isPastFn(e)).length;
  const pastCount = events.filter((e) => isPastFn(e)).length;
  const pendingPaymentsCount = payments.filter((p) =>
    ["PENDING", "PROOF_SUBMITTED", "UNDER_REVIEW"].includes(p.verificationStatus || p.status)
  ).length;
  const unreadMessagesCount = messages.filter((m) => !m.isRead).length;

  return (
    <div className="pt-24 sm:pt-28 pb-14 sm:pb-20 min-h-screen bg-[#060b16]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 space-y-4 sm:space-y-6">
        {/* Clean Header */}
        <div className="glass-card p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <img
              src={branding.logoUrl || "/assets/aces-logo.jpeg"}
              alt="ACES Logo"
              className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl object-contain bg-white/5 border border-white/10 p-1 flex-shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">
                  ACES Control Panel
                </h1>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black uppercase tracking-wider border inline-flex items-center gap-1 ${
                    isSuperAdmin
                      ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
                      : "bg-electric-blue/20 text-electric-cyan border-electric-blue/30"
                  }`}
                >
                  <ShieldCheck size={11} />
                  <span>
                    {isSuperAdmin ? "Superadmin" : "Event Admin"}
                  </span>
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                <strong className="text-white">{user?.fullName || user?.name}</strong> • {user?.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadAllAdminData}
              disabled={refreshing}
              className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-white/5 hover:bg-white/10 text-[11px] sm:text-xs font-semibold text-slate-300 border border-white/10 inline-flex items-center gap-1.5"
            >
              <RefreshCw size={12} className={refreshing ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>
            <Link
              to="/"
              target="_blank"
              className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-white/5 hover:bg-white/10 text-[11px] sm:text-xs font-semibold text-electric-cyan border border-white/10 inline-flex items-center gap-1.5"
            >
              <span>Site</span>
              <ExternalLink size={12} />
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate("/");
              }}
              className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-[11px] sm:text-xs font-semibold text-rose-400 border border-rose-500/20 inline-flex items-center gap-1.5"
            >
              <LogOut size={12} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Scrollable Mobile / Wrapped Desktop Navigation Tabs */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto flex-nowrap sm:flex-wrap scrollbar-none bg-navy-900/70 p-1.5 sm:p-2 rounded-2xl border border-white/10">
          {accessibleTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setSelectedEventForDesk(null);
                }}
                className={`px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1.5 sm:gap-2 whitespace-nowrap flex-shrink-0 ${
                  isActive
                    ? "bg-gradient-to-r from-electric-blue to-electric-indigo text-white shadow-lg shadow-blue-500/20"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
                {tab.id === "live_events" && (
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] bg-black/30 text-white">
                    {liveCount}
                  </span>
                )}
                {tab.id === "live_events" && pendingPaymentsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white font-black">
                    {pendingPaymentsCount}
                  </span>
                )}
                {tab.id === "past_events" && (
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] bg-black/30 text-white">
                    {pastCount}
                  </span>
                )}
                {tab.id === "team" && (
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] bg-black/30 text-white">
                    {teamList.length}
                  </span>
                )}
                {tab.id === "gallery" && (
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] bg-black/30 text-white">
                    {albums.length}
                  </span>
                )}
                {tab.id === "messages" && (
                  <>
                    <span className="px-1.5 py-0.5 rounded-md text-[10px] bg-black/30 text-white">
                      {messages.length}
                    </span>
                    {unreadMessagesCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-electric-cyan text-navy-950 font-black">
                        {unreadMessagesCount}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </div>

        {dashboardSuccess && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 size={15} /> {dashboardSuccess}
            </span>
            <button type="button" onClick={() => setDashboardSuccess("")} className="text-emerald-200 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {dashboardError && (
          <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertCircle size={15} className="text-rose-400" /> {dashboardError}
            </span>
            <button type="button" onClick={() => setDashboardError("")} className="text-rose-200 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Active Tab Workspace */}
        {loading ? (
          <div className="p-16 text-center text-xs text-slate-400 glass-card rounded-3xl">
            Loading ACES Control Panel...
          </div>
        ) : (
          <Suspense fallback={<RouteLoadingFallback label="Loading admin module..." />}>
            <div className="min-h-[500px]">
              {activeTab === "live_events" && (
                <EventsDeskView
                  mode="live"
                  events={events}
                  payments={payments}
                  driveStatus={driveStatus}
                  onReloadAll={loadAllAdminData}
                  onCreateEvent={openCreateEvent}
                  onEditEvent={openEditEvent}
                  onDeleteEvent={handleDeleteEvent}
                  onToggleStatus={handleToggleEventStatus}
                  onOpenScanner={(evId) => {
                    setScannerEventId(evId || "ALL");
                    setScannerActivated(true);
                    setIsScannerOpen(true);
                  }}
                  onInspectPayment={(pay, isReadOnly) =>
                    setInspectingPayment(pay ? { ...pay, isReadOnly: Boolean(isReadOnly) } : null)
                  }
                  selectedEventForDesk={selectedEventForDesk}
                  setSelectedEventForDesk={setSelectedEventForDesk}
                  attendeesRefreshKey={attendeesRefreshKey}
                />
              )}

              {activeTab === "past_events" && (
                <EventsDeskView
                  mode="past"
                  events={events}
                  payments={payments}
                  driveStatus={driveStatus}
                  onReloadAll={loadAllAdminData}
                  onCreateEvent={openCreateEvent}
                  onEditEvent={openEditEvent}
                  onDeleteEvent={handleDeleteEvent}
                  onToggleStatus={handleToggleEventStatus}
                  onOpenScanner={(evId) => {
                    setScannerEventId(evId || "ALL");
                    setScannerActivated(true);
                    setIsScannerOpen(true);
                  }}
                  onInspectPayment={(pay, isReadOnly) =>
                    setInspectingPayment(pay ? { ...pay, isReadOnly: Boolean(isReadOnly) } : null)
                  }
                  onCreateGalleryForEvent={(ev) => {
                    setGalleryPrefillEvent(ev);
                    setActiveTab("gallery");
                    setSelectedEventForDesk(null);
                  }}
                  selectedEventForDesk={selectedEventForDesk}
                  setSelectedEventForDesk={setSelectedEventForDesk}
                  attendeesRefreshKey={attendeesRefreshKey}
                />
              )}

              {activeTab === "team" && isSuperAdmin && (
                <TeamHierarchyTab teamList={teamList} onReload={loadAllAdminData} />
              )}

              {activeTab === "gallery" && (
                <EventGalleryTab
                  albums={albums}
                  events={events}
                  prefillEvent={galleryPrefillEvent}
                  onClearPrefill={() => setGalleryPrefillEvent(null)}
                  onReload={loadAllAdminData}
                />
              )}

              {activeTab === "messages" && (
                <ContactMessagesTab
                  messages={messages}
                  emailStatus={emailStatus}
                  presidentEmail={branding.presidentEmail || branding.contactEmail}
                  onReload={loadAllAdminData}
                />
              )}

              {activeTab === "website_contents" && isSuperAdmin && (
                <WebsiteContentsTab
                  branding={branding}
                  setBranding={setBranding}
                  usersList={usersList}
                  currentUserId={user?._id || user?.id}
                  emailSettings={emailSettings}
                  setEmailSettings={setEmailSettings}
                  onReload={loadAllAdminData}
                />
              )}
            </div>
          </Suspense>
        )}
      </div>

      {/* Modals (Loaded On-Demand) */}
      {isEventModalOpen && (
        <Suspense fallback={null}>
          <EventFormModal
            isOpen={isEventModalOpen}
            editingEventId={editingEventId}
            eventForm={eventForm}
            setEventForm={setEventForm}
            onClose={() => setIsEventModalOpen(false)}
            onSave={handleSaveEvent}
            onDelete={handleDeleteEvent}
          />
        </Suspense>
      )}

      {scannerActivated && (
        <Suspense fallback={null}>
          <QrScannerModal
            isOpen={isScannerOpen}
            onClose={() => setIsScannerOpen(false)}
            events={events}
            payments={payments}
            initialEventId={scannerEventId}
            onCheckInSuccess={() => {
              setAttendeesRefreshKey((k) => k + 1);
              loadAllAdminData();
            }}
            onInspectPayment={(pay) =>
              setInspectingPayment(pay ? { ...pay, isReadOnly: false } : null)
            }
          />
        </Suspense>
      )}

      {inspectingPayment && (
        <Suspense fallback={null}>
          <PaymentInspectModal
            payment={inspectingPayment}
            readOnly={Boolean(inspectingPayment?.isReadOnly)}
            emailStatus={emailStatus}
            onClose={() => setInspectingPayment(null)}
            onDecisionSuccess={(res) => {
              setDashboardError("");
              setDashboardSuccess("");
              if (res?.emailError && !res?.emailSkipped) {
                setDashboardError(
                  `Payment status updated, but participant email failed: ${res.emailError}${
                    res.emailHint ? ` (${res.emailHint})` : ""
                  }`
                );
              } else if (res?.message) {
                setDashboardSuccess(res.message);
              }
              setAttendeesRefreshKey((k) => k + 1);
              loadAllAdminData();
            }}
          />
        </Suspense>
      )}
    </div>
  );
};

export default AdminDashboard;
