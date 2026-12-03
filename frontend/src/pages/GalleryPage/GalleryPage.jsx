import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Sparkles,
  ZoomIn,
  Play,
  Pause,
  Calendar,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  Image as ImageIcon,
  AlertCircle,
} from "lucide-react";
import { api, resolveMediaUrl } from "../../services/api.js";

const isVideoMedia = (item) =>
  item?.mediaType === "VIDEO" ||
  /\.(mp4|webm|mov|m4v|ogg|mkv)(\?.*)?$/i.test(item?.url || "");

const slideVariants = {
  enter: (direction) => ({
    x: direction > 0 ? 120 : -120,
    opacity: 0,
    scale: 0.98,
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
  },
  exit: (direction) => ({
    x: direction < 0 ? 120 : -120,
    opacity: 0,
    scale: 0.98,
  }),
};

export const GalleryPage = () => {
  const [albums, setAlbums] = useState([]);
  const [selectedAlbum, setSelectedAlbum] = useState(null);
  const [selectedMedia, setSelectedMedia] = useState([]);
  const [loadingAlbum, setLoadingAlbum] = useState(false);

  // Smooth Slider state inside opened event album
  const [slideIndex, setSlideIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1);
  const [autoPlay, setAutoPlay] = useState(true);

  // Sliding Lightbox modal index (-1 when closed)
  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");

  useEffect(() => {
    const fetchGalleryData = async () => {
      try {
        setLoading(true);
        setFetchError("");
        const albumsRes = await api.gallery.getAlbums();
        if (albumsRes.success && albumsRes.albums) {
          setAlbums(albumsRes.albums);
        }
      } catch (err) {
        setFetchError(err.message || "Unable to load past event gallery albums.");
      } finally {
        setLoading(false);
      }
    };
    fetchGalleryData();
  }, []);

  const handleSelectAlbum = async (album) => {
    setSelectedAlbum(album);
    setSelectedMedia(album.media || []);
    setSlideIndex(0);
    setSlideDirection(1);
    setAutoPlay(true);
    setLightboxIndex(-1);
    setFetchError("");

    try {
      setLoadingAlbum(true);
      const res = await api.gallery.getAlbumById(album._id);
      if (res.success) {
        if (res.album) setSelectedAlbum(res.album);
        setSelectedMedia(res.media || []);
      }
    } catch (err) {
      setFetchError(err.message || "Unable to load album media.");
    } finally {
      setLoadingAlbum(false);
    }
  };

  const goToSlide = useCallback(
    (nextIdx, explicitDir) => {
      if (!selectedMedia.length) return;
      const total = selectedMedia.length;
      const normalized = ((nextIdx % total) + total) % total;
      const dir = explicitDir !== undefined ? explicitDir : normalized >= slideIndex ? 1 : -1;
      setSlideDirection(dir);
      setSlideIndex(normalized);
      if (lightboxIndex >= 0) {
        setLightboxIndex(normalized);
      }
    },
    [selectedMedia.length, slideIndex, lightboxIndex]
  );

  // Smooth auto-sliding for opened event image carousel
  useEffect(() => {
    if (!selectedAlbum || !autoPlay || selectedMedia.length <= 1 || lightboxIndex >= 0) return;
    const currentItem = selectedMedia[slideIndex];
    if (isVideoMedia(currentItem)) return;

    const timer = setInterval(() => {
      goToSlide(slideIndex + 1, 1);
    }, 4500);
    return () => clearInterval(timer);
  }, [selectedAlbum, autoPlay, selectedMedia, slideIndex, lightboxIndex, goToSlide]);

  // Keyboard navigation in lightbox & carousel
  useEffect(() => {
    if (!selectedAlbum || selectedMedia.length === 0) return;
    const onKeyDown = (e) => {
      if (e.key === "ArrowRight") {
        goToSlide(slideIndex + 1, 1);
      } else if (e.key === "ArrowLeft") {
        goToSlide(slideIndex - 1, -1);
      } else if (e.key === "Escape" && lightboxIndex >= 0) {
        setLightboxIndex(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedAlbum, selectedMedia.length, slideIndex, lightboxIndex, goToSlide]);

  const activeSlide = selectedMedia[slideIndex] || null;
  const activeSlideIsVideo = isVideoMedia(activeSlide);

  const activeLightboxItem = lightboxIndex >= 0 ? selectedMedia[lightboxIndex] : null;
  const activeLightboxIsVideo = isVideoMedia(activeLightboxItem);

  return (
    <div className="pt-20 sm:pt-28 pb-12 sm:pb-20 min-h-screen">
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-12">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 pb-6 sm:pb-8 border-b border-white/10">
          <div className="space-y-2.5 sm:space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] sm:text-xs text-electric-cyan font-semibold">
              <Sparkles size={13} />
              <span>PAST EVENTS & MEDIA ARCHIVE</span>
            </div>
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-tight">
              Past Events <span className="text-gradient">Gallery</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-normal">
              Memories, photographs, highlights, and Google Drive archives from completed departmental workshops and competitions.
            </p>
          </div>

          {selectedAlbum && (
            <button
              type="button"
              onClick={() => {
                setSelectedAlbum(null);
                setSelectedMedia([]);
                setLightboxIndex(-1);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 text-white text-xs font-semibold hover:bg-white/15 transition-colors self-start md:self-auto"
            >
              <ArrowLeft size={14} />
              <span>Back to All Albums</span>
            </button>
          )}
        </div>

        {fetchError && (
          <div className="mt-6 p-4 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2.5">
            <AlertCircle size={16} className="shrink-0 text-rose-400" />
            <span>{fetchError}</span>
          </div>
        )}

        {/* Selected Album Smooth Slider + Grid */}
        {selectedAlbum ? (
          <div className="mt-8 space-y-8">
            <div className="p-6 sm:p-8 rounded-3xl bg-navy-900 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xl">
              <div className="space-y-2 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-electric-blue/20 text-electric-cyan border border-electric-blue/30">
                    {selectedAlbum.category || "EVENT"}
                  </span>
                  <span className="text-xs text-slate-400">
                    {selectedAlbum.eventDate
                      ? new Date(selectedAlbum.eventDate).toLocaleDateString("en-US", {
                          month: "long",
                          day: "numeric",
                          year: "numeric",
                        })
                      : "Departmental Archive"}
                  </span>
                  {selectedMedia.length > 0 && (
                    <span className="text-[11px] text-slate-300 font-semibold px-2 py-0.5 rounded bg-white/5">
                      {selectedMedia.length} Media Item{selectedMedia.length > 1 ? "s" : ""}
                    </span>
                  )}
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white">{selectedAlbum.title}</h2>
                {selectedAlbum.description && (
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {selectedAlbum.description}
                  </p>
                )}
              </div>

              {selectedAlbum.driveLink && (
                <a
                  href={selectedAlbum.driveLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-black font-bold text-xs shadow-lg shadow-emerald-500/20 hover:brightness-110 transition-all shrink-0"
                >
                  <FolderOpen size={16} />
                  <span>Open Full Photos in Google Drive</span>
                  <ExternalLink size={14} />
                </a>
              )}
            </div>

            {loadingAlbum ? (
              <div className="space-y-4">
                <div className="aspect-[16/9] max-h-[500px] w-full rounded-3xl bg-white/5 animate-pulse" />
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div key={n} className="aspect-[4/3] rounded-xl bg-white/5 animate-pulse" />
                  ))}
                </div>
              </div>
            ) : selectedMedia.length > 0 ? (
              <div className="space-y-8">
                {/* FEATURED SMOOTH EVENT IMAGE CAROUSEL */}
                <div className="glass-card rounded-3xl p-3 sm:p-4 border border-white/15 bg-navy-900/90 shadow-2xl space-y-4">
                  <div className="relative aspect-[16/9] max-h-[540px] w-full rounded-2xl overflow-hidden bg-navy-950 select-none">
                    <AnimatePresence initial={false} custom={slideDirection} mode="wait">
                      <motion.div
                        key={activeSlide?._id || slideIndex}
                        custom={slideDirection}
                        variants={slideVariants}
                        initial="enter"
                        animate="center"
                        exit="exit"
                        transition={{
                          x: { type: "spring", stiffness: 280, damping: 30 },
                          opacity: { duration: 0.25 },
                        }}
                        drag={selectedMedia.length > 1 ? "x" : false}
                        dragConstraints={{ left: 0, right: 0 }}
                        dragElastic={0.2}
                        onDragEnd={(_, info) => {
                          if (info.offset.x < -60) goToSlide(slideIndex + 1, 1);
                          else if (info.offset.x > 60) goToSlide(slideIndex - 1, -1);
                        }}
                        className="absolute inset-0 flex items-center justify-center bg-black/80 cursor-grab active:cursor-grabbing"
                      >
                        {activeSlideIsVideo ? (
                          <video
                            src={resolveMediaUrl(activeSlide?.url)}
                            controls
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <img
                            src={resolveMediaUrl(activeSlide?.url)}
                            alt={activeSlide?.caption || selectedAlbum.title}
                            onError={(e) => {
                              e.currentTarget.src = "/assets/aces-team.jpg";
                            }}
                            className="w-full h-full object-contain"
                          />
                        )}
                      </motion.div>
                    </AnimatePresence>

                    {/* Subtle Gradient Overlay */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-navy-950/95 via-navy-950/40 to-transparent" />

                    {/* Prev / Next Slider Controls */}
                    {selectedMedia.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => goToSlide(slideIndex - 1, -1)}
                          aria-label="Previous slide"
                          className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/55 hover:bg-electric-blue text-white border border-white/20 backdrop-blur-md flex items-center justify-center transition-all shadow-lg"
                        >
                          <ChevronLeft size={20} />
                        </button>
                        <button
                          type="button"
                          onClick={() => goToSlide(slideIndex + 1, 1)}
                          aria-label="Next slide"
                          className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/55 hover:bg-electric-blue text-white border border-white/20 backdrop-blur-md flex items-center justify-center transition-all shadow-lg"
                        >
                          <ChevronRight size={20} />
                        </button>
                      </>
                    )}

                    {/* Top Controls: Counter + Auto-slide toggle + Zoom */}
                    <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2">
                      <span className="px-3 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[11px] font-bold text-white">
                        {slideIndex + 1} / {selectedMedia.length}
                      </span>

                      <div className="flex items-center gap-2">
                        {selectedMedia.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setAutoPlay((p) => !p)}
                            className="px-3 py-1 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
                          >
                            {autoPlay ? <Pause size={12} className="text-electric-cyan" /> : <Play size={12} className="text-emerald-400" />}
                            <span>{autoPlay ? "Pause Slide" : "Auto Slide"}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setLightboxIndex(slideIndex)}
                          className="px-3 py-1 rounded-full bg-black/65 hover:bg-electric-blue backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
                        >
                          <ZoomIn size={12} />
                          <span className="hidden sm:inline">Fullscreen</span>
                        </button>
                      </div>
                    </div>

                    {/* Caption Overlay */}
                    {activeSlide?.caption && (
                      <div className="absolute bottom-3 left-4 right-4 z-10 flex items-center justify-between">
                        <p className="text-xs sm:text-sm text-white font-semibold truncate drop-shadow">
                          {activeSlide.caption}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Interactive Thumbnail Strip */}
                  {selectedMedia.length > 1 && (
                    <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-thin">
                      {selectedMedia.map((med, idx) => {
                        const isVid = isVideoMedia(med);
                        const isActive = idx === slideIndex;
                        return (
                          <button
                            key={med._id || idx}
                            type="button"
                            onClick={() => goToSlide(idx, idx > slideIndex ? 1 : -1)}
                            className={`relative w-20 sm:w-24 aspect-[4/3] rounded-xl overflow-hidden flex-shrink-0 border-2 transition-all ${
                              isActive
                                ? "border-electric-cyan scale-105 shadow-lg shadow-electric-cyan/25"
                                : "border-white/10 opacity-60 hover:opacity-100"
                            }`}
                          >
                            {isVid ? (
                              <div className="relative w-full h-full bg-navy-950 flex items-center justify-center">
                                <video
                                  src={resolveMediaUrl(med.url)}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  className="w-full h-full object-cover opacity-70"
                                />
                                <Play size={18} className="absolute text-white drop-shadow" />
                              </div>
                            ) : (
                              <img
                                src={resolveMediaUrl(med.url)}
                                alt={med.caption || `Slide ${idx + 1}`}
                                loading="lazy"
                                decoding="async"
                                onError={(e) => {
                                  e.currentTarget.src = "/assets/aces-team.jpg";
                                }}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* All Event Photos Grid Below */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                      All Highlights ({selectedMedia.length})
                    </h3>
                    <span className="text-[11px] text-slate-500">Click any photo to open sliding viewer</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {selectedMedia.map((med, idx) => {
                      const isVideo = isVideoMedia(med);
                      return (
                        <motion.div
                          key={med._id || idx}
                          initial={{ opacity: 0, y: 15 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.35, delay: Math.min(idx * 0.04, 0.3) }}
                          whileHover={{ y: -4 }}
                          onClick={() => {
                            goToSlide(idx);
                            setLightboxIndex(idx);
                          }}
                          className={`glass-card rounded-2xl overflow-hidden border cursor-pointer group ${
                            idx === slideIndex ? "border-electric-cyan/60" : "border-white/10"
                          }`}
                        >
                          <div className="relative aspect-[4/3] bg-navy-950 overflow-hidden">
                            {isVideo ? (
                              <div className="relative w-full h-full flex items-center justify-center bg-black/60">
                                <video
                                  src={resolveMediaUrl(med.url)}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  className="w-full h-full object-cover opacity-80"
                                />
                                <Play size={40} className="absolute text-white drop-shadow-lg" />
                              </div>
                            ) : (
                              <img
                                src={resolveMediaUrl(med.url)}
                                alt={med.caption || selectedAlbum.title}
                                loading="lazy"
                                decoding="async"
                                onError={(e) => {
                                  e.currentTarget.src = "/assets/aces-team.jpg";
                                }}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                            )}

                            <div className="absolute inset-0 bg-gradient-to-t from-navy-950/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-4">
                              <div className="text-white text-xs font-semibold flex items-center justify-between w-full">
                                <span>{med.caption || "Open Photo Viewer"}</span>
                                <ZoomIn size={16} className="text-electric-cyan" />
                              </div>
                            </div>
                          </div>

                          {med.caption && (
                            <div className="p-3 bg-navy-900/60">
                              <p className="text-xs text-slate-300 truncate">{med.caption}</p>
                            </div>
                          )}
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-12 text-center text-xs text-slate-400 glass-card rounded-2xl space-y-3">
                <ImageIcon size={32} className="mx-auto text-slate-600" />
                {selectedAlbum.driveLink ? (
                  <>
                    <p className="text-sm text-white font-semibold">
                      Full Photo &amp; Video Collection is hosted on Google Drive!
                    </p>
                    <p className="max-w-md mx-auto text-slate-400">
                      Click the green Google Drive button above to browse and download original high-resolution photos from this event.
                    </p>
                  </>
                ) : (
                  <p>No individual photos uploaded for this album yet. Check back soon!</p>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-10 space-y-10">
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-72 rounded-3xl bg-white/5 animate-pulse" />
                ))}
              </div>
            ) : albums.length === 0 ? (
              <div className="p-14 text-center rounded-3xl glass-card border border-white/10 space-y-2">
                <ImageIcon size={36} className="mx-auto text-slate-600" />
                <h3 className="text-lg font-bold text-white">No Gallery Albums Yet</h3>
                <p className="text-xs text-slate-400">
                  Past event highlights and Google Drive archives will appear here once published.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {albums.map((album, idx) => {
                  const coverUrl =
                    resolveMediaUrl(album.coverImageUrl || album.coverMediaUrl) ||
                    "/assets/events/Kachurli_Ashram_Shala_Event.jpg";
                  return (
                    <motion.div
                      key={album._id}
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, delay: Math.min(idx * 0.06, 0.35) }}
                      whileHover={{ y: -6 }}
                      onClick={() => handleSelectAlbum(album)}
                      className="rounded-3xl overflow-hidden bg-navy-900 border border-white/10 hover:border-electric-cyan/40 cursor-pointer group flex flex-col justify-between shadow-xl shadow-black/40 transition-colors"
                    >
                      <div>
                        <div className="relative aspect-[16/10] bg-navy-950 overflow-hidden">
                          <img
                            src={coverUrl}
                            alt={album.title}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.src = "/assets/aces-team.jpg";
                            }}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/20 to-transparent" />

                          <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-navy-950/80 text-electric-cyan backdrop-blur border border-white/15">
                              {album.category || "EVENT"}
                            </span>
                            {album.driveLink && (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/90 text-black flex items-center gap-1 shadow">
                                <FolderOpen size={11} />
                                <span>Drive Link</span>
                              </span>
                            )}
                          </div>

                          <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] text-slate-300">
                            <span className="flex items-center gap-1.5 font-medium">
                              <Calendar size={13} className="text-slate-400" />
                              {album.eventDate
                                ? new Date(album.eventDate).toLocaleDateString("en-US", {
                                    month: "short",
                                    year: "numeric",
                                  })
                                : "Archive"}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-black/60 text-[10px] font-semibold text-white">
                              {album.mediaCount || 0} Photos
                            </span>
                          </div>
                        </div>

                        <div className="p-6 space-y-2">
                          <h3 className="text-lg font-bold text-white group-hover:text-electric-cyan transition-colors">
                            {album.title}
                          </h3>
                          {album.description && (
                            <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                              {album.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="p-6 pt-0 flex items-center justify-between text-xs font-semibold text-electric-cyan group-hover:underline">
                        <span>Explore Album & Slider →</span>
                        {album.driveLink && (
                          <span className="text-emerald-400 text-[11px] flex items-center gap-1">
                            Drive Ready <ExternalLink size={11} />
                          </span>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Smooth Sliding Fullscreen Lightbox */}
      <AnimatePresence>
        {activeLightboxItem && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/92 backdrop-blur-xl"
            onClick={() => setLightboxIndex(-1)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-5xl w-full rounded-3xl overflow-hidden bg-navy-900 border border-white/15 shadow-2xl relative"
            >
              <button
                type="button"
                onClick={() => setLightboxIndex(-1)}
                className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-navy-950/80 border border-white/20 text-white flex items-center justify-center hover:bg-white/20 transition-colors"
              >
                <X size={18} />
              </button>

              {selectedMedia.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => goToSlide(lightboxIndex - 1, -1)}
                    aria-label="Previous image"
                    className="absolute left-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/65 hover:bg-electric-blue text-white border border-white/20 flex items-center justify-center transition-colors"
                  >
                    <ChevronLeft size={22} />
                  </button>
                  <button
                    type="button"
                    onClick={() => goToSlide(lightboxIndex + 1, 1)}
                    aria-label="Next image"
                    className="absolute right-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/65 hover:bg-electric-blue text-white border border-white/20 flex items-center justify-center transition-colors"
                  >
                    <ChevronRight size={22} />
                  </button>
                </>
              )}

              <div className="h-[72vh] bg-black flex items-center justify-center overflow-hidden relative">
                <AnimatePresence initial={false} custom={slideDirection} mode="wait">
                  <motion.div
                    key={activeLightboxItem._id || lightboxIndex}
                    custom={slideDirection}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{
                      x: { type: "spring", stiffness: 280, damping: 30 },
                      opacity: { duration: 0.2 },
                    }}
                    className="w-full h-full flex items-center justify-center"
                  >
                    {activeLightboxIsVideo ? (
                      <video
                        src={resolveMediaUrl(activeLightboxItem.url)}
                        controls
                        autoPlay
                        className="max-h-[72vh] w-auto max-w-full"
                      />
                    ) : (
                      <img
                        src={resolveMediaUrl(activeLightboxItem.url)}
                        alt={selectedAlbum?.title || "Gallery Media"}
                        onError={(e) => {
                          e.currentTarget.src = "/assets/aces-team.jpg";
                        }}
                        className="max-h-[72vh] w-auto max-w-full object-contain"
                      />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="p-5 sm:p-6 bg-navy-900 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-white">{selectedAlbum?.title}</h3>
                  {activeLightboxItem.caption && (
                    <p className="text-xs text-slate-300">{activeLightboxItem.caption}</p>
                  )}
                </div>
                <span className="text-xs font-mono font-bold text-electric-cyan">
                  {lightboxIndex + 1} / {selectedMedia.length}
                </span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default GalleryPage;
