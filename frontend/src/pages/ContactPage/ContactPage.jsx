import { useEffect, useState } from "react";
import { Mail, Phone, MapPin, Send, CheckCircle2, AlertCircle, MessageSquare, Clock } from "lucide-react";
import { api } from "../../services/api.js";
import { isValidEmail } from "../../utils/formValidation.js";

export const ContactPage = () => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [emailWarning, setEmailWarning] = useState(null);
  const [error, setError] = useState(null);

  const [emailAvailable, setEmailAvailable] = useState(true);
  const [contactInfo, setContactInfo] = useState({
    address:
      "ACES Cabin, Department of Computer Engineering, MVPS's KBT College of Engineering, Udoji Maratha Boarding Campus, Gangapur Road, Nashik - 422013, Maharashtra.",
    email: "aces.kbtcoe@gmail.com",
    phone: "+91 253 2571439",
    workingHours: "Monday to Friday: 9:30 AM to 5:00 PM | Saturday: 9:30 AM to 1:30 PM",
  });

  useEffect(() => {
    Promise.all([
      api.content.get("contact_details").catch(() => ({ success: false })),
      api.content.get("branding").catch(() => ({ success: false })),
      api.content.getPublicEmailStatus().catch(() => ({ success: false })),
    ]).then(([contactRes, brandRes, emailStatusRes]) => {
      const c = contactRes?.data || {};
      const b = brandRes?.data || {};
      if (emailStatusRes?.success) {
        setEmailAvailable(Boolean(emailStatusRes.emailAvailable));
      }
      setContactInfo((prev) => ({
        address: c.address || b.officeAddress || prev.address,
        email: c.email || b.contactEmail || prev.email,
        phone: c.phone || b.contactPhone || prev.phone,
        workingHours: c.workingHours || b.workingHours || prev.workingHours,
      }));
    });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg("");
    setEmailWarning(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();

    if (trimmedName.length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setError("Please enter a valid email address so the club committee can reply.");
      return;
    }
    if (trimmedMessage.length < 2) {
      setError("Please enter your message before sending.");
      return;
    }

    try {
      setSubmitting(true);
      const res = await api.contact.submit({
        name: trimmedName,
        email: trimmedEmail,
        subject: trimmedSubject || "General Inquiry",
        message: trimmedMessage,
      });
      if (res.success) {
        if (res.emailError && !res.emailSkipped) {
          setSuccessMsg("Your message was delivered to the ACES Admin & Superadmin Dashboard Inbox.");
          setEmailWarning({
            message: res.emailError || "Email notification to the ACES President could not be sent.",
            hint: res.emailHint || "Superadmin can check Email & SMTP settings in Website Contents.",
          });
        } else {
          setSuccessMsg(
            res.message ||
              (res.emailDelivered
                ? "Thank you! Your message has been delivered to the ACES Dashboard Inbox and emailed to the President."
                : "Thank you! Your message has been delivered directly to the ACES Admin & Superadmin Dashboard Inbox.")
          );
        }
        setName("");
        setEmail("");
        setSubject("");
        setMessage("");
      }
    } catch (err) {
      setError(err.message || "Failed to submit contact message");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pt-20 sm:pt-28 pb-12 sm:pb-20 min-h-screen">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-12">
        <div className="max-w-3xl space-y-3 sm:space-y-4 mb-8 sm:mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] sm:text-xs text-electric-cyan font-semibold">
            <MessageSquare size={13} />
            <span>GET IN TOUCH WITH ACES</span>
          </div>
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-tight">
            Connect & <span className="text-gradient">Collaborate</span>
          </h1>
          <p className="text-xs sm:text-base text-slate-300 leading-relaxed font-normal">
            Questions about upcoming workshops, sponsorships, or departmental activities? Send us a direct message or use the verified campus contacts below.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-10 lg:gap-12">
          {/* Left Column: Superadmin-Managed Contact Details */}
          <div className="lg:col-span-5 space-y-4 sm:space-y-6">
            <div className="glass-card p-5 sm:p-6 rounded-2xl sm:rounded-3xl border border-white/10 space-y-5 sm:space-y-6">
              <h3 className="text-base font-bold text-white border-b border-white/5 pb-3">
                Official Club Coordinates
              </h3>

              <div className="space-y-4 text-xs">
                <div className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-electric-cyan/15 text-electric-cyan flex items-center justify-center flex-shrink-0 mt-0.5">
                    <MapPin size={16} />
                  </div>
                  <div>
                    <span className="font-semibold text-white block mb-0.5">Department Office</span>
                    <p className="text-slate-400 leading-relaxed">{contactInfo.address}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-electric-blue/15 text-electric-blue flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Mail size={16} />
                  </div>
                  <div>
                    <span className="font-semibold text-white block mb-0.5">Official Email</span>
                    <a
                      href={`mailto:${contactInfo.email}`}
                      className="text-slate-300 hover:text-electric-cyan transition-colors"
                    >
                      {contactInfo.email}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Phone size={16} />
                  </div>
                  <div>
                    <span className="font-semibold text-white block mb-0.5">College & Club Contact</span>
                    <span className="text-slate-400">{contactInfo.phone}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 rounded-2xl sm:rounded-3xl bg-navy-850 border border-white/10 space-y-2.5 sm:space-y-3">
              <h4 className="text-white font-bold text-sm flex items-center gap-2">
                <Clock size={14} className="text-electric-cyan" />
                <span>Working Hours</span>
              </h4>
              <p className="text-xs text-slate-400 leading-relaxed">{contactInfo.workingHours}</p>
            </div>
          </div>

          {/* Right Column: Contact Form */}
          <div className="lg:col-span-7">
            <div className="glass-card p-5 sm:p-8 rounded-2xl sm:rounded-3xl border border-white/10">
              <h3 className="text-xl font-bold text-white mb-2">Send Us a Direct Message</h3>
              <p className="text-xs text-slate-400 mb-6">
                {emailAvailable
                  ? "Every message goes straight to the ACES Admin & Superadmin Dashboard Inbox and notifies the ACES President."
                  : "Every message goes straight to the ACES Admin & Superadmin Dashboard Inbox for quick committee review."}
              </p>

              {successMsg && (
                <div className="p-4 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs mb-4 flex items-start gap-2.5">
                  <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {emailWarning && (
                <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs mb-6 space-y-1">
                  <div className="flex items-start gap-2 font-bold text-amber-300">
                    <AlertCircle size={15} className="shrink-0 mt-0.5" />
                    <span>Email Delivery Issue: {emailWarning.message}</span>
                  </div>
                  {emailWarning.hint && (
                    <p className="text-[11px] text-amber-200/80 pl-6">{emailWarning.hint}</p>
                  )}
                </div>
              )}

              {error && (
                <div className="p-4 rounded-2xl bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs mb-6 flex items-center gap-2">
                  <AlertCircle size={16} />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-slate-300 font-medium mb-1.5">Your Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Atharva Patil"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white placeholder-slate-600 focus:outline-none focus:border-electric-cyan"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-medium mb-1.5">Your Email *</label>
                    <input
                      type="email"
                      required
                      placeholder="e.g. name@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white placeholder-slate-600 focus:outline-none focus:border-electric-cyan"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1.5">Subject (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Query regarding CodeRush 2026 / Partnership / General"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white placeholder-slate-600 focus:outline-none focus:border-electric-cyan"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1.5">Message Content *</label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Type any message or query you have for the ACES committee..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white placeholder-slate-600 focus:outline-none focus:border-electric-cyan"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3.5 rounded-xl bg-gradient-to-r from-electric-blue to-electric-indigo text-white font-bold text-xs shadow-lg shadow-electric-blue/25 hover:shadow-electric-blue/40 transition-all flex items-center justify-center gap-2"
                  >
                    <Send size={14} />
                    <span>{submitting ? "Sending Message..." : "Send Message to ACES"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ContactPage;
