import { useState } from "react";
import {
  MessageSquare,
  Mail,
  CheckCircle2,
  Clock,
  Trash2,
  Search,
  Check,
  RotateCcw,
  Save,
  ExternalLink,
} from "lucide-react";
import { api } from "../../../services/api.js";

export function ContactMessagesTab({
  messages = [],
  emailStatus,
  presidentEmail = "aces.kbtcoe@gmail.com",
  onReload,
}) {
  const [filter, setFilter] = useState("ALL"); // ALL | UNREAD | PENDING | RESOLVED
  const [search, setSearch] = useState("");
  const [notesDraft, setNotesDraft] = useState({});
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const unreadCount = messages.filter((m) => !m.isRead).length;
  const pendingCount = messages.filter((m) => !m.isResolved).length;
  const resolvedCount = messages.filter((m) => m.isResolved).length;

  const filtered = messages
    .filter((m) => {
      if (filter === "UNREAD") return !m.isRead;
      if (filter === "PENDING") return !m.isResolved;
      if (filter === "RESOLVED") return m.isResolved;
      return true;
    })
    .filter((m) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        m.name?.toLowerCase().includes(q) ||
        m.email?.toLowerCase().includes(q) ||
        m.subject?.toLowerCase().includes(q) ||
        m.message?.toLowerCase().includes(q)
      );
    });

  const handleUpdate = async (id, payload, successText) => {
    try {
      setBusyId(id);
      setFeedback(null);
      await api.contact.updateStatus(id, payload);
      if (editingNoteId === id) setEditingNoteId(null);
      if (successText) setFeedback({ type: "success", text: successText });
      await onReload();
    } catch (err) {
      setFeedback({ type: "error", text: err.message || "Failed to update message." });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id, senderName) => {
    if (!window.confirm(`Delete message from ${senderName}?`)) return;
    try {
      setBusyId(id);
      setFeedback(null);
      await api.contact.delete(id);
      setFeedback({ type: "success", text: `Deleted inquiry from ${senderName}.` });
      await onReload();
    } catch (err) {
      setFeedback({ type: "error", text: err.message || "Failed to delete message." });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <MessageSquare size={18} className="text-electric-cyan" />
            <span>Visitor &amp; President Contact Inbox</span>
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-400">
            All messages submitted on the Contact page are visible here to both Superadmin and Event Admins.
            {emailStatus?.available
              ? ` Live SMTP alerts also forward to ${presidentEmail}.`
              : " Works seamlessly without email."}
          </p>
        </div>

        <span
          className={`self-start sm:self-auto px-3 py-1 rounded-full text-[10px] font-bold uppercase border ${
            emailStatus?.available
              ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
              : "bg-cyan-500/15 text-cyan-300 border-cyan-500/30"
          }`}
        >
          {emailStatus?.available ? "Dashboard + Email Alerts ON" : "Dashboard Inbox Mode (No Email)"}
        </span>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-2xl border text-xs ${
            feedback.type === "success"
              ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/15 border-rose-500/30 text-rose-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {[
            { id: "ALL", label: `All (${messages.length})` },
            { id: "UNREAD", label: `Unread (${unreadCount})` },
            { id: "PENDING", label: `Open (${pendingCount})` },
            { id: "RESOLVED", label: `Resolved (${resolvedCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl font-semibold transition-colors ${
                filter === tab.id
                  ? "bg-electric-blue text-white shadow"
                  : "bg-white/5 text-slate-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            placeholder="Search sender, email, subject..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-navy-950 border border-white/10 text-xs text-white"
          />
        </div>
      </div>

      {/* Message List */}
      {filtered.length === 0 ? (
        <div className="p-12 text-center glass-card rounded-3xl border border-white/10 space-y-2">
          <MessageSquare size={32} className="mx-auto text-slate-600" />
          <h3 className="text-sm font-bold text-white">No Messages Found</h3>
          <p className="text-xs text-slate-400">
            Visitor inquiries submitted through the public Contact Us page appear here immediately.
          </p>
        </div>
      ) : (
        <div className="space-y-3 sm:space-y-4">
          {filtered.map((msg) => {
            const currentNote = notesDraft[msg._id] ?? msg.notes ?? "";
            const isBusy = busyId === msg._id;
            return (
              <div
                key={msg._id}
                className={`glass-card p-4 sm:p-5 rounded-2xl sm:rounded-3xl border transition-all space-y-3 text-xs ${
                  !msg.isRead
                    ? "border-electric-cyan/40 bg-navy-900/90"
                    : msg.isResolved
                    ? "border-emerald-500/20 bg-navy-950/60"
                    : "border-white/10 bg-navy-950/70"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {!msg.isRead && (
                        <span className="px-2 py-0.5 rounded-full bg-electric-cyan/20 text-electric-cyan text-[10px] font-bold uppercase">
                          New
                        </span>
                      )}
                      {msg.isResolved ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold uppercase inline-flex items-center gap-1">
                          <CheckCircle2 size={10} /> Resolved
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold uppercase inline-flex items-center gap-1">
                          <Clock size={10} /> Open
                        </span>
                      )}
                      <h4 className="text-sm font-bold text-white break-words">
                        {msg.subject || "Club Contact Inquiry"}
                      </h4>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                      <span>
                        From: <strong className="text-slate-200">{msg.name}</strong>
                      </span>
                      <a
                        href={`mailto:${msg.email}?subject=Re: ${encodeURIComponent(msg.subject || "ACES KBTCOE")}`}
                        className="text-electric-cyan hover:underline inline-flex items-center gap-1"
                      >
                        <Mail size={11} />
                        <span>{msg.email}</span>
                        <ExternalLink size={10} />
                      </a>
                      <span>{new Date(msg.createdAt).toLocaleString()}</span>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                    {!msg.isRead && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdate(msg._id, { isRead: true }, "Marked as read.")}
                        className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Check size={12} />
                        <span>Mark Read</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleUpdate(
                          msg._id,
                          { isResolved: !msg.isResolved, isRead: true },
                          !msg.isResolved ? "Marked as resolved." : "Reopened inquiry."
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 ${
                        msg.isResolved
                          ? "bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                          : "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                      }`}
                    >
                      {msg.isResolved ? <RotateCcw size={12} /> : <CheckCircle2 size={12} />}
                      <span>{msg.isResolved ? "Reopen" : "Resolve"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(msg._id, msg.name)}
                      className="p-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20"
                      title="Delete message"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Full Visitor Message Body */}
                <div className="p-3.5 rounded-2xl bg-navy-950 border border-white/10 text-slate-200 leading-relaxed whitespace-pre-line break-words">
                  {msg.message}
                </div>

                {/* Internal Coordinator Note (Explicit Edit -> Save / Cancel) */}
                {editingNoteId === msg._id ? (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Enter internal coordinator remark / follow-up note..."
                      value={currentNote}
                      onChange={(e) =>
                        setNotesDraft((prev) => ({ ...prev, [msg._id]: e.target.value }))
                      }
                      className="flex-1 px-3 py-2 rounded-xl bg-navy-950 border border-electric-cyan/40 text-white text-xs focus:outline-none"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleUpdate(
                            msg._id,
                            { notes: currentNote, isRead: true },
                            "Coordinator note saved."
                          )
                        }
                        className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs inline-flex items-center justify-center gap-1.5"
                      >
                        <Save size={12} />
                        <span>{isBusy ? "Saving..." : "Save Note"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setNotesDraft((prev) => {
                            const next = { ...prev };
                            delete next[msg._id];
                            return next;
                          });
                          setEditingNoteId(null);
                        }}
                        className="flex-1 sm:flex-initial px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold text-xs border border-white/10"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 px-3 py-2 rounded-xl bg-navy-950/60 border border-white/5">
                    <span className="text-[11px] text-slate-400">
                      <strong className="text-slate-300">Coordinator Remark:</strong>{" "}
                      {msg.notes ? (
                        <span className="text-slate-200">{msg.notes}</span>
                      ) : (
                        <span className="italic text-slate-500">No remark added yet</span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotesDraft((prev) => ({ ...prev, [msg._id]: msg.notes || "" }));
                        setEditingNoteId(msg._id);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-electric-cyan text-[11px] font-bold border border-white/10"
                    >
                      {msg.notes ? "Edit Note" : "Add Note"}
                    </button>
                  </div>
                )}

                {(msg.resolvedBy || msg.readBy) && (
                  <div className="text-[10px] text-slate-500 flex flex-wrap gap-3">
                    {msg.readBy && <span>Viewed by: {msg.readBy}</span>}
                    {msg.isResolved && msg.resolvedBy && (
                      <span className="text-emerald-400/80">
                        Resolved by: {msg.resolvedBy}{" "}
                        {msg.resolvedAt ? `(${new Date(msg.resolvedAt).toLocaleString()})` : ""}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ContactMessagesTab;
