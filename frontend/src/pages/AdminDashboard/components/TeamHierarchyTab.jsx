import { useState } from "react";
import {
  Plus,
  Edit2,
  Trash2,
  ArrowUp,
  ArrowDown,
  X,
  UploadCloud,
  RefreshCw,
  Crown,
  Award,
  Users,
  GraduationCap,
  AlertCircle,
} from "lucide-react";
import { api } from "../../../services/api.js";
import { ALLOWED_IMAGE_ACCEPT, validateUploadFile } from "../../../utils/fileValidation.js";
import { isValidEmail, isValidHttpUrl } from "../../../utils/formValidation.js";

const TIERS = [
  { key: "FACULTY", label: "Tier 0: Staff / Faculty Coordinators (Featured on Homepage)", badge: "bg-emerald-500/20 text-emerald-300", icon: GraduationCap },
  { key: "PRESIDENT", label: "Tier 1: President (Featured on Homepage)", badge: "bg-amber-500/20 text-amber-300", icon: Crown },
  { key: "VICE_PRESIDENT", label: "Tier 2: Vice Presidents", badge: "bg-indigo-500/20 text-indigo-300", icon: Award },
  { key: "EXECUTIVE", label: "Tier 3: Execution Team & Leads", badge: "bg-electric-blue/20 text-electric-cyan", icon: Users },
  { key: "COMMITTEE", label: "Tier 4: Committee Members", badge: "bg-slate-700/60 text-slate-300", icon: Users },
];

const DEFAULT_TEAM_FORM = {
  name: "",
  tier: "COMMITTEE",
  designation: "Committee Member",
  department: "Computer Engineering",
  academicYear: "TE",
  displayOrder: 10,
  photoUrl: "/assets/aces-team.jpg",
  email: "",
  bio: "",
  linkedinUrl: "",
  githubUrl: "",
  isPublished: true,
};

export function TeamHierarchyTab({ teamList, onReload }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(DEFAULT_TEAM_FORM);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bannerError, setBannerError] = useState("");
  const [modalError, setModalError] = useState("");

  const openAddModal = (defaultTier = "COMMITTEE") => {
    setEditingId(null);
    setModalError("");
    const defaultRole =
      defaultTier === "PRESIDENT"
        ? "President"
        : defaultTier === "VICE_PRESIDENT"
        ? "Vice President"
        : defaultTier === "FACULTY"
        ? "Faculty Coordinator"
        : defaultTier === "EXECUTIVE"
        ? "Event Coordinator"
        : "Committee Member";
    setForm({
      ...DEFAULT_TEAM_FORM,
      tier: defaultTier,
      designation: defaultRole,
      displayOrder: (teamList.length || 0) + 1,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (member) => {
    setEditingId(member._id);
    setModalError("");
    setForm({
      name: member.name || "",
      tier: member.tier || "COMMITTEE",
      designation: member.designation || member.role || "Committee Member",
      department: member.department || "Computer Engineering",
      academicYear: member.academicYear || "TE",
      displayOrder: member.displayOrder ?? 100,
      photoUrl: member.photoUrl || "/assets/aces-team.jpg",
      email: member.email || "",
      bio: member.bio || "",
      linkedinUrl: member.linkedinUrl || member.linkedin || "",
      githubUrl: member.githubUrl || member.github || "",
      isPublished: member.isPublished !== false,
    });
    setIsModalOpen(true);
  };

  const handlePhotoUpload = async (file) => {
    if (!file) return;
    setModalError("");
    const check = validateUploadFile(file, {
      maxSizeMB: 20,
      label: "Member portrait photo",
    });
    if (!check.valid) {
      setModalError(check.error);
      return;
    }

    try {
      setUploadingPhoto(true);
      const fd = new FormData();
      fd.append("photo", file);
      const res = await api.team.uploadPhoto(fd);
      if (res.success && (res.photoUrl || res.url)) {
        setForm((prev) => ({ ...prev, photoUrl: res.photoUrl || res.url }));
      }
    } catch (err) {
      setModalError(err.message || "Failed to upload team member photo");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setModalError("");
    if (!form.name?.trim() || form.name.trim().length < 2) {
      setModalError("Member full name must be at least 2 characters.");
      return;
    }
    if (!form.designation?.trim() || form.designation.trim().length < 2) {
      setModalError("Designation / Role title must be at least 2 characters.");
      return;
    }
    if (form.linkedinUrl && !isValidHttpUrl(form.linkedinUrl)) {
      setModalError("LinkedIn URL must start with https:// or http://.");
      return;
    }
    if (form.githubUrl && !isValidHttpUrl(form.githubUrl)) {
      setModalError("GitHub URL must start with https:// or http://.");
      return;
    }
    if (form.email && !isValidEmail(form.email)) {
      setModalError("Please enter a valid email address for the team member.");
      return;
    }
    try {
      setSaving(true);
      const payload = {
        ...form,
        email: form.email?.trim() || "",
        role: form.designation,
        displayOrder: Number(form.displayOrder) || 100,
      };
      if (editingId) {
        await api.team.update(editingId, payload);
      } else {
        await api.team.add(payload);
      }
      setIsModalOpen(false);
      onReload();
    } catch (err) {
      setModalError(err.message || "Failed to save team member");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Remove this member from the ACES Team Page?")) return;
    setBannerError("");
    try {
      await api.team.delete(id);
      onReload();
    } catch (err) {
      setBannerError(err.message || "Failed to delete team member");
    }
  };

  const handleMoveOrder = async (tierMembers, index, direction) => {
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= tierMembers.length) return;
    const reordered = [...tierMembers];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(swapIdx, 0, moved);
    setBannerError("");
    try {
      await Promise.all(
        reordered.map((m, idx) => api.team.update(m._id, { displayOrder: idx + 1 }))
      );
      onReload();
    } catch (err) {
      setBannerError(err.message || "Failed to update display order");
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-lg font-bold text-white">Team Hierarchy Builder</h2>
          <p className="text-xs text-slate-400">
            Purely Superadmin-managed committee structure. Members appear in strict hierarchy on the public Team page without individual login profiles.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAddModal("EXECUTIVE")}
          className="px-4 py-2 rounded-xl bg-electric-blue text-white text-xs font-bold hover:bg-blue-600 shadow-lg shadow-blue-500/20 flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus size={14} />
          <span>Add Team Member</span>
        </button>
      </div>

      {bannerError && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0 text-rose-400" />
            <span>{bannerError}</span>
          </div>
          <button type="button" onClick={() => setBannerError("")} className="text-rose-300 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Grouped by Hierarchy Tiers */}
      <div className="space-y-6">
        {TIERS.map((tier) => {
          const Icon = tier.icon;
          const members = teamList
            .filter((m) => (m.tier || "COMMITTEE") === tier.key)
            .sort((a, b) => (a.displayOrder ?? 100) - (b.displayOrder ?? 100));

          return (
            <div key={tier.key} className="glass-card p-5 rounded-3xl border border-white/10 space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className={`p-2 rounded-xl ${tier.badge}`}>
                    <Icon size={16} />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {tier.label} ({members.length})
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openAddModal(tier.key)}
                  className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-electric-cyan border border-white/10 flex items-center gap-1"
                >
                  <Plus size={12} />
                  <span>Add to Tier</span>
                </button>
              </div>

              {members.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  No members added under {tier.label}.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {members.map((m, idx) => (
                    <div
                      key={m._id}
                      className="p-4 rounded-2xl bg-navy-950 border border-white/10 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={m.photoUrl || "/assets/aces-team.jpg"}
                          alt={m.name}
                          className="w-12 h-12 rounded-xl object-cover object-top border border-white/15 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-white text-xs truncate">{m.name}</div>
                          <div className="text-[11px] text-electric-cyan font-semibold truncate">
                            {m.designation || m.role}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {m.academicYear} • #{m.displayOrder ?? idx + 1}{" "}
                            {!m.isPublished && (
                              <span className="text-amber-400 font-bold">(Hidden)</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveOrder(members, idx, -1)}
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 disabled:opacity-30"
                          title="Move Up"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === members.length - 1}
                          onClick={() => handleMoveOrder(members, idx, 1)}
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 disabled:opacity-30"
                          title="Move Down"
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(m)}
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300"
                          title="Edit"
                        >
                          <Edit2 size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(m._id)}
                          className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400"
                          title="Delete"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add / Edit Team Member Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-xl bg-navy-900 border border-white/15 rounded-3xl p-6 sm:p-8 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-bold text-white">
                {editingId ? "Edit Team Member" : "Add Member to Team Hierarchy"}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 text-rose-400 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              {/* Photo Upload */}
              <div className="flex items-center gap-4 p-3 rounded-2xl bg-navy-950 border border-white/10">
                <img
                  src={form.photoUrl || "/assets/aces-team.jpg"}
                  alt="Member Preview"
                  className="w-16 h-16 rounded-xl object-cover object-top border border-white/20 shrink-0"
                />
                <div className="flex-1 space-y-1.5">
                  <span className="font-semibold text-white block">Member Portrait Photo</span>
                  <p className="text-[11px] text-slate-400">
                    Allowed formats: <span className="text-slate-200 font-semibold">JPG, JPEG, PNG, WEBP</span> &bull; Max size: <span className="text-slate-200 font-semibold">20 MB</span>
                  </p>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-electric-blue/20 border border-electric-blue/40 text-electric-cyan font-bold cursor-pointer hover:bg-electric-blue/30">
                    {uploadingPhoto ? (
                      <>
                        <RefreshCw size={12} className="animate-spin" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <UploadCloud size={13} />
                        <span>Upload Photo</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept={ALLOWED_IMAGE_ACCEPT}
                      className="hidden"
                      disabled={uploadingPhoto}
                      onChange={(e) => {
                        const selected = e.target.files?.[0];
                        e.target.value = "";
                        if (selected) handlePhotoUpload(selected);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Hierarchy Tier *</label>
                  <select
                    value={form.tier}
                    onChange={(e) => setForm({ ...form, tier: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                  >
                    <option value="PRESIDENT">President (Tier 1)</option>
                    <option value="VICE_PRESIDENT">Vice President (Tier 2)</option>
                    <option value="EXECUTIVE">Execution Team / Lead (Tier 3)</option>
                    <option value="COMMITTEE">Committee Member (Tier 4)</option>
                    <option value="FACULTY">Faculty Coordinator</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Post / Designation *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Treasurer, Technical Lead..."
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-semibold text-slate-300 block mb-1">Year</label>
                    <select
                      value={form.academicYear}
                      onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                      className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                    >
                      <option value="FE">FE</option>
                      <option value="SE">SE</option>
                      <option value="TE">TE</option>
                      <option value="BE">BE</option>
                      <option value="FACULTY">Faculty</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-300 block mb-1">Order</label>
                    <input
                      type="number"
                      value={form.displayOrder}
                      onChange={(e) => setForm({ ...form, displayOrder: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-300 block mb-1">LinkedIn URL (Optional)</label>
                  <input
                    type="url"
                    placeholder="https://linkedin.com/in/..."
                    value={form.linkedinUrl}
                    onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-300 block mb-1">GitHub URL (Optional)</label>
                  <input
                    type="url"
                    placeholder="https://github.com/..."
                    value={form.githubUrl}
                    onChange={(e) => setForm({ ...form, githubUrl: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="font-semibold text-slate-300 block mb-1">
                    Official Email ID {form.tier === "PRESIDENT" ? "(Used for Contact Page President Notifications)" : "(Optional)"}
                  </label>
                  <input
                    type="email"
                    placeholder={form.tier === "PRESIDENT" ? "president.aces@kbtcoe.org" : "member@kbtcoe.org"}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                  />
                  {form.tier === "PRESIDENT" && (
                    <p className="text-[11px] text-amber-300/90 mt-1">
                      If Website Contents &gt; President Email ID is blank, visitor contact messages are routed to this email.
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="font-semibold text-slate-300 block mb-1">Short Role Bio (Optional)</label>
                  <textarea
                    rows={2}
                    value={form.bio}
                    onChange={(e) => setForm({ ...form, bio: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isPublished}
                      onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                      className="rounded bg-navy-950 border-white/10"
                    />
                    <span className="font-semibold text-white">Display on public Team Page</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 text-slate-300 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-electric-blue text-white font-bold hover:bg-blue-600"
                >
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Add to Hierarchy"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default TeamHierarchyTab;
