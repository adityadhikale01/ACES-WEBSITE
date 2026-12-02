import { useEffect, useState } from "react";
import {
  Plus,
  Image as ImageIcon,
  Edit2,
  Trash2,
  FolderOpen,
  ExternalLink,
  UploadCloud,
  RefreshCw,
  X,
  Calendar,
  Play,
  AlertCircle,
} from "lucide-react";
import { api, resolveMediaUrl } from "../../../services/api.js";
import {
  ALLOWED_IMAGE_ACCEPT,
  ALLOWED_GALLERY_MEDIA_ACCEPT,
  validateUploadFile,
} from "../../../utils/fileValidation.js";
import { isValidHttpUrl } from "../../../utils/formValidation.js";

const DEFAULT_ALBUM_FORM = {
  title: "",
  category: "EVENT",
  eventId: "",
  eventDate: new Date().toISOString().split("T")[0],
  description: "",
  driveLink: "",
  coverImageUrl: "/assets/aces-team.jpg",
  isPublished: true,
};

export function EventGalleryTab({ albums, events, prefillEvent, onClearPrefill, onReload }) {
  const [isAlbumModalOpen, setIsAlbumModalOpen] = useState(false);
  const [editingAlbumId, setEditingAlbumId] = useState(null);
  const [albumForm, setAlbumForm] = useState(DEFAULT_ALBUM_FORM);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [savingAlbum, setSavingAlbum] = useState(false);
  const [galleryError, setGalleryError] = useState("");
  const [albumModalError, setAlbumModalError] = useState("");
  const [mediaModalError, setMediaModalError] = useState("");

  // Media manager modal for an album
  const [managingAlbum, setManagingAlbum] = useState(null);
  const [albumMedia, setAlbumMedia] = useState([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState("");
  const [mediaCaption, setMediaCaption] = useState("");

  useEffect(() => {
    if (prefillEvent) {
      setEditingAlbumId(null);
      setAlbumModalError("");
      setAlbumForm({
        title: prefillEvent.title || "",
        category: prefillEvent.category || "EVENT",
        eventId: prefillEvent._id || "",
        eventDate: prefillEvent.startDate
          ? new Date(prefillEvent.startDate).toISOString().split("T")[0]
          : new Date().toISOString().split("T")[0],
        description: prefillEvent.shortDescription || prefillEvent.description || "",
        driveLink: "",
        coverImageUrl: prefillEvent.posterUrl || "/assets/aces-team.jpg",
        isPublished: true,
      });
      setIsAlbumModalOpen(true);
      if (onClearPrefill) onClearPrefill();
    }
  }, [prefillEvent]);

  const openCreateModal = () => {
    setEditingAlbumId(null);
    setAlbumModalError("");
    setAlbumForm(DEFAULT_ALBUM_FORM);
    setIsAlbumModalOpen(true);
  };

  const openEditModal = (album) => {
    setEditingAlbumId(album._id);
    setAlbumModalError("");
    setAlbumForm({
      title: album.title || "",
      category: album.category || "EVENT",
      eventId: typeof album.eventId === "object" ? album.eventId?._id : album.eventId || "",
      eventDate: album.eventDate ? new Date(album.eventDate).toISOString().split("T")[0] : "",
      description: album.description || "",
      driveLink: album.driveLink || "",
      coverImageUrl: album.coverImageUrl || album.coverMediaUrl || "/assets/aces-team.jpg",
      isPublished: album.isPublished !== false,
    });
    setIsAlbumModalOpen(true);
  };

  const handleLinkPastEvent = (evId) => {
    const matched = events.find((e) => e._id === evId);
    if (!matched) {
      setAlbumForm((prev) => ({ ...prev, eventId: "" }));
      return;
    }
    setAlbumForm((prev) => ({
      ...prev,
      eventId: matched._id,
      title: prev.title || matched.title,
      category: matched.category || prev.category,
      eventDate: matched.startDate
        ? new Date(matched.startDate).toISOString().split("T")[0]
        : prev.eventDate,
      coverImageUrl:
        prev.coverImageUrl === "/assets/aces-team.jpg" && matched.posterUrl
          ? matched.posterUrl
          : prev.coverImageUrl,
    }));
  };

  const handleCoverUpload = async (file) => {
    if (!file) return;
    setAlbumModalError("");
    const check = validateUploadFile(file, {
      maxSizeMB: 20,
      label: "Album cover image",
    });
    if (!check.valid) {
      setAlbumModalError(check.error);
      return;
    }

    try {
      setUploadingCover(true);
      const fd = new FormData();
      fd.append("cover", file);
      const res = await api.gallery.uploadCover(fd);
      if (res.success && (res.coverImageUrl || res.url)) {
        setAlbumForm((prev) => ({ ...prev, coverImageUrl: res.coverImageUrl || res.url }));
      }
    } catch (err) {
      setAlbumModalError(err.message || "Failed to upload cover photo");
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSaveAlbum = async (e) => {
    e.preventDefault();
    setAlbumModalError("");
    if (!albumForm.title?.trim() || albumForm.title.trim().length < 2) {
      setAlbumModalError("Album title must be at least 2 characters.");
      return;
    }
    if (albumForm.driveLink && !isValidHttpUrl(albumForm.driveLink)) {
      setAlbumModalError("Google Drive link must be a valid URL starting with https:// or http://.");
      return;
    }
    try {
      setSavingAlbum(true);
      const payload = {
        ...albumForm,
        coverMediaUrl: albumForm.coverImageUrl,
        eventId: albumForm.eventId || undefined,
      };
      if (editingAlbumId) {
        await api.gallery.updateAlbum(editingAlbumId, payload);
      } else {
        await api.gallery.createAlbum(payload);
      }
      setIsAlbumModalOpen(false);
      onReload();
    } catch (err) {
      setAlbumModalError(err.message || "Failed to save gallery album");
    } finally {
      setSavingAlbum(false);
    }
  };

  const handleDeleteAlbum = async (id) => {
    if (!window.confirm("Delete this gallery album and all uploaded photos?")) return;
    setGalleryError("");
    try {
      await api.gallery.deleteAlbum(id);
      if (managingAlbum?._id === id) setManagingAlbum(null);
      onReload();
    } catch (err) {
      setGalleryError(err.message || "Failed to delete album");
    }
  };

  const openManageMedia = async (album) => {
    setManagingAlbum(album);
    setMediaModalError("");
    setAlbumMedia([]);
    try {
      setLoadingMedia(true);
      const res = await api.gallery.getAlbumById(album._id);
      if (res.success) {
        setAlbumMedia(res.media || []);
      }
    } catch {
      setAlbumMedia([]);
    } finally {
      setLoadingMedia(false);
    }
  };

  const handleUploadMediaFiles = async (files) => {
    const fileList = Array.isArray(files) ? files : Array.from(files || []);
    if (fileList.length === 0 || !managingAlbum) return;
    setMediaModalError("");

    for (const file of fileList) {
      const isVid =
        file.type?.startsWith("video/") ||
        /\.(mp4|webm|mov|m4v)$/i.test(file.name || "");
      const check = validateUploadFile(file, {
        maxSizeMB: isVid ? 100 : 25,
        allowVideos: true,
        allowedExtensions: ["jpg", "jpeg", "png", "webp", "gif", "avif", "mp4", "webm", "mov", "m4v"],
        label: file.name || "Gallery media",
      });
      if (!check.valid) {
        setMediaModalError(check.error);
        return;
      }
    }

    let uploadedCount = 0;
    try {
      setUploadingMedia(true);
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        setUploadProgressText(`Uploading ${i + 1}/${fileList.length}: ${file.name}`);
        const fd = new FormData();
        fd.append("media", file);
        if (mediaCaption.trim()) fd.append("caption", mediaCaption.trim());
        await api.gallery.uploadMedia(managingAlbum._id, fd);
        uploadedCount += 1;
      }
      setMediaCaption("");
    } catch (err) {
      setMediaModalError(err.message || "Failed to upload media item");
    } finally {
      setUploadProgressText("");
      setUploadingMedia(false);
      if (uploadedCount > 0) {
        try {
          const refreshed = await api.gallery.getAlbumById(managingAlbum._id);
          if (refreshed.success) {
            setAlbumMedia(refreshed.media || []);
            if (refreshed.album) setManagingAlbum(refreshed.album);
          }
          onReload();
        } catch {}
      }
    }
  };

  const handleDeleteMediaItem = async (mediaId) => {
    if (!managingAlbum || !window.confirm("Remove this photo/video?")) return;
    setMediaModalError("");
    try {
      await api.gallery.deleteMedia(managingAlbum._id, mediaId);
      setAlbumMedia((prev) => prev.filter((m) => m._id !== mediaId));
      onReload();
    } catch (err) {
      setMediaModalError(err.message || "Failed to delete media");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-lg font-bold text-white">Past Events Gallery Management</h2>
          <p className="text-xs text-slate-400">
            Showcase event highlights on the public Gallery page. Upload photos directly or attach a Google Drive link.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 rounded-xl bg-electric-blue text-white text-xs font-bold hover:bg-blue-600 shadow-lg shadow-blue-500/20 flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus size={14} />
          <span>New Event Album</span>
        </button>
      </div>

      {galleryError && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0 text-rose-400" />
            <span>{galleryError}</span>
          </div>
          <button type="button" onClick={() => setGalleryError("")} className="text-rose-300 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {albums.length === 0 ? (
        <div className="p-12 text-center glass-card rounded-3xl border border-white/10 space-y-3">
          <ImageIcon size={36} className="mx-auto text-slate-600" />
          <h3 className="text-base font-bold text-white">No Past Event Albums Yet</h3>
          <p className="text-xs text-slate-400">
            Create an album for any concluded event and add photos or a shared Google Drive folder link.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {albums.map((alb) => (
            <div
              key={alb._id}
              className="glass-card rounded-3xl border border-white/10 overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="relative aspect-[16/9] bg-navy-950 overflow-hidden">
                  <img
                    src={resolveMediaUrl(alb.coverImageUrl || alb.coverMediaUrl) || "/assets/aces-team.jpg"}
                    alt={alb.title}
                    onError={(e) => {
                      e.currentTarget.src = "/assets/aces-team.jpg";
                    }}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-transparent to-transparent" />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-black/70 text-electric-cyan border border-white/10">
                      {alb.category || "EVENT"}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                        alb.isPublished !== false
                          ? "bg-emerald-500/80 text-black"
                          : "bg-slate-700 text-slate-300"
                      }`}
                    >
                      {alb.isPublished !== false ? "Published" : "Hidden"}
                    </span>
                  </div>

                  <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[10px] text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Calendar size={11} />
                      {alb.eventDate ? new Date(alb.eventDate).toLocaleDateString() : "—"}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-black/70 text-white font-semibold">
                      {alb.mediaCount || 0} Photos
                    </span>
                  </div>
                </div>

                <div className="p-5 space-y-2">
                  <h4 className="font-bold text-white text-sm line-clamp-1">{alb.title}</h4>
                  {alb.description && (
                    <p className="text-xs text-slate-400 line-clamp-2">{alb.description}</p>
                  )}

                  {alb.driveLink && (
                    <a
                      href={alb.driveLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/25 transition-colors"
                    >
                      <FolderOpen size={12} />
                      <span>Google Drive Folder Attached</span>
                      <ExternalLink size={10} />
                    </a>
                  )}
                </div>
              </div>

              <div className="p-5 pt-0 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openManageMedia(alb)}
                  className="flex-1 py-2 px-3 rounded-xl bg-electric-blue text-white text-xs font-bold hover:bg-blue-600 transition-colors"
                >
                  Manage Photos ({alb.mediaCount || 0})
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(alb)}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10"
                  title="Edit Album / Drive Link"
                >
                  <Edit2 size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteAlbum(alb._id)}
                  className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30"
                  title="Delete Album"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Album Modal */}
      {isAlbumModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-xl bg-navy-900 border border-white/15 rounded-3xl p-6 sm:p-8 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-bold text-white">
                {editingAlbumId ? "Edit Event Album & Drive Link" : "Create Past Event Gallery Album"}
              </h3>
              <button
                type="button"
                onClick={() => setIsAlbumModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveAlbum} className="space-y-4 text-xs">
              {albumModalError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 text-rose-400 mt-0.5" />
                  <span>{albumModalError}</span>
                </div>
              )}

              {/* Cover Upload */}
              <div className="flex items-center gap-4 p-3 rounded-2xl bg-navy-950 border border-white/10">
                <img
                  src={resolveMediaUrl(albumForm.coverImageUrl) || "/assets/aces-team.jpg"}
                  alt="Cover Preview"
                  onError={(e) => {
                    e.currentTarget.src = "/assets/aces-team.jpg";
                  }}
                  className="w-24 h-16 rounded-xl object-cover border border-white/20 shrink-0"
                />
                <div className="flex-1 space-y-1.5">
                  <span className="font-semibold text-white block">Album Cover Thumbnail</span>
                  <p className="text-[11px] text-slate-400">
                    Allowed formats: <span className="text-slate-200 font-semibold">JPG, JPEG, PNG, WEBP</span> &bull; Max size: <span className="text-slate-200 font-semibold">20 MB</span>
                  </p>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-electric-blue/20 border border-electric-blue/40 text-electric-cyan font-bold cursor-pointer hover:bg-electric-blue/30">
                    {uploadingCover ? (
                      <>
                        <RefreshCw size={12} className="animate-spin" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <UploadCloud size={13} />
                        <span>Upload Cover Image</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept={ALLOWED_IMAGE_ACCEPT}
                      className="hidden"
                      disabled={uploadingCover}
                      onChange={(e) => {
                        const selected = e.target.files?.[0];
                        e.target.value = "";
                        if (selected) handleCoverUpload(selected);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1">
                  Link to Past Event (Optional)
                </label>
                <select
                  value={albumForm.eventId}
                  onChange={(e) => handleLinkPastEvent(e.target.value)}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                >
                  <option value="">-- Standalone / Custom Album --</option>
                  {events.map((ev) => (
                    <option key={ev._id} value={ev._id}>
                      {ev.title} ({new Date(ev.startDate || ev.eventDate).toLocaleDateString()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-semibold text-slate-300 block mb-1">Album Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. TechFest 2026 Highlights"
                    value={albumForm.title}
                    onChange={(e) => setAlbumForm({ ...albumForm, title: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Category</label>
                  <select
                    value={albumForm.category}
                    onChange={(e) => setAlbumForm({ ...albumForm, category: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                  >
                    <option value="EVENT">Event</option>
                    <option value="FLAGSHIP">Flagship</option>
                    <option value="WORKSHOP">Workshop</option>
                    <option value="CODING">Coding</option>
                    <option value="SOCIAL_INITIATIVE">Social Initiative</option>
                    <option value="COMMUNITY">Community</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Event Date</label>
                  <input
                    type="date"
                    value={albumForm.eventDate}
                    onChange={(e) => setAlbumForm({ ...albumForm, eventDate: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                  />
                </div>
              </div>

              {/* Google Drive Link Option */}
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-1.5">
                <label className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <FolderOpen size={14} />
                  <span>Google Drive Photos Link (Optional)</span>
                </label>
                <input
                  type="url"
                  placeholder="https://drive.google.com/drive/folders/..."
                  value={albumForm.driveLink}
                  onChange={(e) => setAlbumForm({ ...albumForm, driveLink: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-emerald-500/30 rounded-xl text-white font-mono"
                />
                <p className="text-[10px] text-emerald-200/80">
                  Leave a Google Drive shared folder link so students can access high-res event photos directly.
                </p>
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={albumForm.description}
                  onChange={(e) => setAlbumForm({ ...albumForm, description: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={albumForm.isPublished}
                  onChange={(e) => setAlbumForm({ ...albumForm, isPublished: e.target.checked })}
                  className="rounded bg-navy-950 border-white/10"
                />
                <span className="font-semibold text-white">Published on Public Gallery Page</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsAlbumModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 text-slate-300 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAlbum}
                  className="px-5 py-2 rounded-xl bg-electric-blue text-white font-bold hover:bg-blue-600"
                >
                  {savingAlbum ? "Saving..." : editingAlbumId ? "Save Album" : "Create Album"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Album Photos Modal */}
      {managingAlbum && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-3xl bg-navy-900 border border-white/15 rounded-3xl p-6 sm:p-8 space-y-5 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">{managingAlbum.title} — Media</h3>
                <p className="text-xs text-slate-400">
                  Upload photos/videos or check the Google Drive archive link.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManagingAlbum(null)}
                className="text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            {managingAlbum.driveLink && (
              <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-2 text-emerald-300 font-semibold truncate">
                  <FolderOpen size={15} className="shrink-0" />
                  <span className="truncate">{managingAlbum.driveLink}</span>
                </div>
                <a
                  href={managingAlbum.driveLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1 rounded-lg bg-emerald-500 text-black font-bold shrink-0 inline-flex items-center gap-1"
                >
                  <span>Open Drive</span>
                  <ExternalLink size={11} />
                </a>
              </div>
            )}

            {/* Upload Media Form */}
            <div className="p-4 rounded-2xl bg-navy-950 border border-white/10 space-y-3 text-xs">
              {mediaModalError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 text-rose-400 mt-0.5" />
                  <span>{mediaModalError}</span>
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  placeholder="Optional caption for uploaded photos..."
                  value={mediaCaption}
                  onChange={(e) => setMediaCaption(e.target.value)}
                  className="flex-1 px-3 py-2 bg-navy-900 border border-white/10 rounded-xl text-white"
                />
                <label className="cursor-pointer px-4 py-2 rounded-xl bg-electric-blue hover:bg-blue-600 text-white font-bold inline-flex items-center justify-center gap-1.5">
                  {uploadingMedia ? (
                    <>
                      <RefreshCw size={13} className="animate-spin" />
                      <span>{uploadProgressText || "Uploading..."}</span>
                    </>
                  ) : (
                    <>
                      <UploadCloud size={14} />
                      <span>Upload Photos / Videos</span>
                    </>
                  )}
                  <input
                    type="file"
                    multiple
                    accept={ALLOWED_GALLERY_MEDIA_ACCEPT}
                    className="hidden"
                    disabled={uploadingMedia}
                    onChange={(e) => {
                      const selectedFiles = Array.from(e.target.files || []);
                      e.target.value = "";
                      if (selectedFiles.length > 0) handleUploadMediaFiles(selectedFiles);
                    }}
                  />
                </label>
              </div>
              <p className="text-[11px] text-slate-400">
                Allowed formats:{" "}
                <span className="text-slate-200 font-semibold">JPG, JPEG, PNG, WEBP, GIF, MP4, WEBM, MOV</span>{" "}
                &bull; Max size: <span className="text-slate-200 font-semibold">25 MB images (10 MB Cloudinary Free) &bull; 100 MB videos</span>
              </p>
            </div>

            {loadingMedia ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading media...</div>
            ) : albumMedia.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-white/10 rounded-2xl">
                No direct photos or videos uploaded to this album yet.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {albumMedia.map((m) => {
                  const isVideo =
                    m.mediaType === "VIDEO" ||
                    /\.(mp4|webm|mov|m4v|ogg|mkv)(\?.*)?$/i.test(m.url || "");
                  const mediaSrc = resolveMediaUrl(m.url);
                  return (
                    <div
                      key={m._id}
                      className="relative group rounded-2xl overflow-hidden bg-navy-950 border border-white/10"
                    >
                      <div className="aspect-[4/3] bg-black flex items-center justify-center relative">
                        {isVideo ? (
                          <video
                            src={mediaSrc}
                            controls
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <img
                            src={mediaSrc}
                            alt={m.caption || "Media"}
                            onError={(e) => {
                              e.currentTarget.src = "/assets/aces-team.jpg";
                            }}
                            className="w-full h-full object-cover"
                          />
                        )}
                        {isVideo && (
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-white text-[9px] font-bold uppercase inline-flex items-center gap-1 pointer-events-none">
                            <Play size={9} /> Video
                          </span>
                        )}
                      </div>
                      {m.caption && (
                        <div className="p-2 text-[10px] text-slate-300 truncate">{m.caption}</div>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteMediaItem(m._id)}
                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-rose-600 text-white opacity-0 group-hover:opacity-100 transition-opacity shadow"
                        title="Delete Photo"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default EventGalleryTab;
