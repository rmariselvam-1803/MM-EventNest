import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Send,
} from 'lucide-react';
import type { OfficeSettings } from '../types';
import { IMAGES } from '../data/mockData';
import {
  DEFAULT_OFFICE_SETTINGS,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsLinkUrl,
} from '../utils/contactInfo';
import { SmartImage } from '../components/SmartImage';
import { isStrictTenDigitPhone, sanitizePhoneInput } from '../utils/phone';

export interface ContactInquiryPayload {
  name: string;
  email: string;
  phone: string;
  topic: string;
  message: string;
}

interface ContactPageProps {
  onSendInquiry: (inquiry: ContactInquiryPayload) => Promise<void> | void;
  officeSettings?: OfficeSettings;
}

export function ContactPage({
  onSendInquiry,
  officeSettings = DEFAULT_OFFICE_SETTINGS,
}: ContactPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState('Wedding Event Decoration');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const mapEmbedUrl = buildGoogleMapsEmbedUrl(
    officeSettings.latitude,
    officeSettings.longitude
  );
  const mapLinkUrl = buildGoogleMapsLinkUrl(
    officeSettings.latitude,
    officeSettings.longitude
  );
  const cleanPhoneHref = `tel:${officeSettings.phone.replace(/[^+\d]/g, '')}`;
  const cleanEmailHref = `mailto:${officeSettings.email.trim()}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (phone.trim() && !isStrictTenDigitPhone(phone)) {
      setError('Phone number must be strictly 10 digits (10 digits only).');
      return;
    }
    if (message.trim().length < 10) {
      setError('Please share a brief note about your event or inquiry (at least 10 characters).');
      return;
    }
    setError('');
    setSubmitted(true);
    void onSendInquiry({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      topic,
      message: message.trim(),
    });
  };

  return (
    <div className="bg-[#FAF8F5] min-h-screen pb-20">
      <section className="hero-gradient text-white py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <p className="text-sm font-semibold text-[#F5B841]">Concierge &amp; Consultations</p>
          <h1 className="font-serif text-4xl sm:text-5xl font-bold mt-2">
            Connect with Our Event Directors
          </h1>
          <p className="text-base text-white/80 mt-3 max-w-2xl">
            Schedule a private tasting, venue walkthrough, corporate proposal, or concert
            production briefing.
          </p>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Contact Info & Studio Photo */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-3xl overflow-hidden luxury-shadow h-56">
              <SmartImage
                src={IMAGES.party}
                alt="MM EventNest ballroom event design"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">Office &amp; Concierge</h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A] bg-[#16A34A]/10 px-2.5 py-1 rounded-full">
                  Official Office
                </span>
              </div>
              <div className="space-y-4 text-sm text-[#1E293B]">
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-[#4C1D95] mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="space-y-1.5 min-w-0">
                    <p className="font-semibold">{officeSettings.officeName}</p>
                    <p className="text-xs text-[#64748B] leading-relaxed">
                      {officeSettings.address}
                    </p>
                    <p className="text-[11px] text-[#64748B] tabular-nums">
                      Coordinates: {officeSettings.latitude.toFixed(5)},{' '}
                      {officeSettings.longitude.toFixed(5)}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="w-5 h-5 text-[#4C1D95] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <a
                      href={cleanPhoneHref}
                      className="font-semibold tabular-nums hover:text-[#4C1D95] transition-colors"
                    >
                      {officeSettings.phone}
                    </a>
                    <p className="text-xs text-[#64748B]">Direct Concierge &amp; WhatsApp Desk</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Mail className="w-5 h-5 text-[#4C1D95] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <a
                      href={cleanEmailHref}
                      className="font-semibold hover:text-[#4C1D95] transition-colors break-all"
                    >
                      {officeSettings.email}
                    </a>
                    <p className="text-xs text-[#64748B]">Proposals &amp; Corporate Inquiries</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="w-5 h-5 text-[#4C1D95] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">{officeSettings.hours}</p>
                    <p className="text-xs text-[#64748B]">Private weekend consultations available</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Inquiry Form */}
          <div className="lg:col-span-7 bg-white rounded-3xl p-7 sm:p-9 luxury-shadow border border-[#1E1B4B]/8">
            {submitted ? (
              <div className="py-10 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-[#16A34A]/12 text-[#16A34A] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
                </div>
                <h2 className="font-serif text-3xl font-bold text-[#1E1B4B]">
                  Thank You, {name}
                </h2>
                <p className="text-sm text-[#64748B] max-w-md mx-auto">
                  Your inquiry regarding <strong>{topic}</strong> has been assigned to a senior MM
                  EventNest concierge. Expect a response within 2 business hours.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setName('');
                    setEmail('');
                    setPhone('');
                    setMessage('');
                  }}
                  className="btn-gold px-6 py-3 rounded-xl text-sm font-semibold"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                    Send a Concierge Inquiry
                  </h2>
                  <p className="text-sm text-[#64748B] mt-1">
                    Tell us about your occasion, preferred city, and ideal dates.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-name" className="block text-sm font-medium text-[#1E1B4B] mb-1.5">
                      Full Name *
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                      className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-sm font-medium text-[#1E1B4B] mb-1.5">
                      Email Address *
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-phone" className="block text-sm font-medium text-[#1E1B4B] mb-1.5">
                      Phone Number (10 digits)
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                      placeholder="8270365531"
                      className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-topic" className="block text-sm font-medium text-[#1E1B4B] mb-1.5">
                      Service Interest
                    </label>
                    <select
                      id="contact-topic"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 bg-[#FAF8F5] text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    >
                      <option>Wedding Event Decoration</option>
                      <option>Travelling Package</option>
                      <option>Music Concert &amp; Ticketing</option>
                      <option>Birthday &amp; Corporate Party</option>
                      <option>Photography &amp; Videography</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-msg" className="block text-sm font-medium text-[#1E1B4B] mb-1.5">
                    Event Details *
                  </label>
                  <textarea
                    id="contact-msg"
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share your tentative event date, city, guest count, and vision..."
                    className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                  />
                </div>

                {error && (
                  <p className="text-xs text-[#DC2626] bg-[#DC2626]/8 px-3 py-2 rounded-xl">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="btn-gold px-7 py-3.5 rounded-2xl text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  Submit Concierge Inquiry
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Office Location Map */}
        <div className="bg-white rounded-3xl overflow-hidden luxury-shadow border border-[#1E1B4B]/8">
          <div className="p-6 sm:p-7 border-b border-[#1E1B4B]/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#4C1D95]">
                Verified Studio Pin
              </p>
              <h2 className="font-serif text-2xl font-bold text-[#1E1B4B] mt-0.5">
                Where Our Office Is Located
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-1">
                {officeSettings.address}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href={mapLinkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-gold px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                Open in Google Maps
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="w-full h-[340px] sm:h-[420px] bg-[#FAF8F5]">
            <iframe
              title="MM EventNest Office Location Map"
              src={mapEmbedUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="w-full h-full border-0"
              allowFullScreen
            />
          </div>
        </div>
      </section>
    </div>
  );
}
