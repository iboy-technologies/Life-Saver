import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Globe2,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
  XCircle,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { FALLBACK_COUNTRIES } from '../lib/countries';
import { isBloodCompatible } from '../lib/matching';
import { BLOOD_TYPES, type BloodType, type RecoveryStory, type SupportedCountry } from '../types/database';
import { useAuth } from '../features/auth/AuthContext';

function StoryCard({ story }: { story: RecoveryStory }) {
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const photos = story.photo_urls || [];

  useEffect(() => {
    if (photos.length <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setSlide((s) => (s + 1) % photos.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [photos.length, paused]);

  return (
    <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col">
      {photos.length > 0 && (
        <div
          className="relative h-56 bg-slate-100 overflow-hidden"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={() => setPaused(true)}
          onTouchEnd={() => setPaused(false)}
        >
          <div
            className="flex h-full transition-transform duration-700 ease-in-out"
            style={{ transform: `translateX(-${slide * 100}%)` }}
          >
            {photos.map((url, idx) => (
              <img
                key={`${url}-${idx}`}
                src={url}
                alt={`${story.title} (${idx + 1})`}
                className="w-full h-full object-cover shrink-0"
              />
            ))}
          </div>
          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setSlide((s) => (s - 1 + photos.length) % photos.length)}
                className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/50 text-white hover:bg-black/70 transition"
                aria-label="Previous photo"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSlide((s) => (s + 1) % photos.length)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/50 text-white hover:bg-black/70 transition"
                aria-label="Next photo"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1.5">
                {photos.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSlide(idx)}
                    aria-label={`Slide ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === slide ? 'w-5 bg-white' : 'w-1.5 bg-white/60'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className="p-5 space-y-2.5 flex-1 flex flex-col">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="rounded-full bg-brand-50 text-brand-800 px-2.5 py-0.5 text-[11px] font-semibold">
            {story.organ}
          </span>
          {story.country_code && (
            <span className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-[11px]">
              {story.country_code}
            </span>
          )}
        </div>
        <h3 className="font-semibold text-slate-900 text-base">{story.title}</h3>
        <p className="text-xs font-medium text-brand-700">{story.patient_display_name}</p>
        <p className="text-sm text-slate-600 leading-relaxed flex-1">{story.story_text}</p>

        {story.video_url && (
          <div className="pt-2">
            {story.video_url.includes('youtube.com') || story.video_url.includes('youtu.be') ? (
              <a
                href={story.video_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline"
              >
                Watch Recovery Interview →
              </a>
            ) : (
              <video controls className="w-full rounded-xl max-h-48 bg-black" src={story.video_url} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function LandingPage() {
  const { user, profile } = useAuth();
  const [countries, setCountries] = useState<SupportedCountry[]>(FALLBACK_COUNTRIES);
  const [stories, setStories] = useState<RecoveryStory[]>([]);
  const [verifiedHospCount, setVerifiedHospCount] = useState<number>(0);

  // Interactive ABO compatibility checker
  const [checkDonorBlood, setCheckDonorBlood] = useState<BloodType>('O-');
  const [checkPatientBlood, setCheckPatientBlood] = useState<BloodType>('A+');

  // Financial Support / Donation state
  const [donationAmount, setDonationAmount] = useState(25);
  const [donationCause, setDonationCause] = useState('general_welfare');
  const [donorName, setDonorName] = useState('');
  const [donorEmail, setDonorEmail] = useState('');
  const [donationMsg, setDonationMsg] = useState('');
  const [donating, setDonating] = useState(false);
  const [donationNotice, setDonationNotice] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const donationId = params.get('donation_id');
    const orderId = params.get('token');
    const ppStatus = params.get('paypal_status');
    if (donationId && ppStatus === 'cancelled') {
      setDonationNotice('Donation checkout was cancelled.');
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }
    if (donationId && orderId && ppStatus === 'success') {
      setDonating(true);
      supabase.functions
        .invoke('paypal-pay', {
          body: { action: 'donate-verify', orderId, donationId },
        })
        .then(({ data, error }) => {
          setDonating(false);
          if (error) {
            setDonationNotice(`Could not verify donation: ${error.message}`);
          } else if (data?.verified) {
            setDonationNotice(`Thank you for your generous support! PayPal Ref: ${data.reference}`);
          }
          window.history.replaceState({}, '', window.location.pathname);
        });
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase
      .from('supported_countries')
      .select('*')
      .eq('is_active', true)
      .order('name')
      .then(({ data }) => {
        if (data && data.length > 0) setCountries(data as SupportedCountry[]);
      });

    supabase
      .from('recovery_stories')
      .select('*')
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setStories(data as RecoveryStory[]);
      });

    supabase
      .from('hospitals')
      .select('id', { count: 'exact', head: true })
      .eq('verification_status', 'verified')
      .then(({ count }) => {
        if (typeof count === 'number') setVerifiedHospCount(count);
      });
  }, []);

  const compatible = isBloodCompatible(checkDonorBlood, checkPatientBlood);

  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-teal-800 to-slate-900 text-white p-6 md:p-12 shadow-lg animate-fade-up">
        <div className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-teal-400/20 blur-3xl animate-float-slow" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-emerald-300/15 blur-3xl" />

        <div className="relative max-w-2xl space-y-4">
          <span
            className="inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur px-3 py-1 text-xs font-medium animate-pop-in"
            style={{ animationDelay: '60ms' }}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <Globe2 className="w-3.5 h-3.5" />
            Global Hospital-Verified Organ Network
          </span>
          <h1
            className="text-3xl md:text-5xl font-bold tracking-tight leading-tight animate-pop-in"
            style={{ animationDelay: '160ms' }}
          >
            Connecting organ donors, patients, and verified hospitals.
          </h1>
          <p
            className="text-teal-100 text-sm md:text-base leading-relaxed animate-pop-in"
            style={{ animationDelay: '260ms' }}
          >
            Life-Saver streamlines organ donor pledges, patient waitlists, and hospital compatibility matching across
            participating countries—with mandatory hospital verification to keep every match safe and accountable.
          </p>
          <div className="flex flex-wrap gap-3 pt-2 animate-pop-in" style={{ animationDelay: '360ms' }}>
            {user && profile ? (
              <Link
                to={`/${profile.role}`}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-brand-800 font-semibold text-sm hover:bg-teal-50 hover:scale-[1.02] active:scale-[0.98] transition"
              >
                Go to my {profile.role} portal <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/auth?mode=signup&role=donor"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-brand-800 font-semibold text-sm hover:bg-teal-50 hover:scale-[1.02] active:scale-[0.98] transition"
                >
                  Register as Donor <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/auth?mode=signup&role=hospital"
                  className="px-5 py-3 rounded-xl bg-teal-600/60 border border-white/30 text-white font-semibold text-sm hover:bg-teal-600 hover:scale-[1.02] transition"
                >
                  Hospital Onboarding
                </Link>
              </>
            )}
            <button
              type="button"
              onClick={() => document.getElementById('donate-section')?.scrollIntoView({ behavior: 'smooth' })}
              className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-amber-400 text-slate-950 font-semibold text-sm hover:bg-amber-300 hover:scale-[1.02] active:scale-[0.98] transition"
            >
              <HeartHandshake className="w-4 h-4" />
              Support Financially
            </button>
            <Link
              to="/team-partners"
              className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-white/10 border border-white/25 text-white font-semibold text-sm hover:bg-white/20 transition"
            >
              <Users className="w-4 h-4" />
              Team & Partners
            </Link>
          </div>
        </div>
      </section>

      {/* Live Network Stats */}
      <section className="grid grid-cols-3 gap-3 md:gap-4 animate-fade-up">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 text-center transition hover:shadow-md">
          <p className="text-2xl md:text-3xl font-bold text-brand-700">{countries.length}</p>
          <p className="text-xs text-slate-600 mt-0.5">Active Countries</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 text-center transition hover:shadow-md">
          <p className="text-2xl md:text-3xl font-bold text-brand-700">{verifiedHospCount}</p>
          <p className="text-xs text-slate-600 mt-0.5">Verified Hospitals</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 text-center transition hover:shadow-md">
          <p className="text-2xl md:text-3xl font-bold text-brand-700">{stories.length}</p>
          <p className="text-xs text-slate-600 mt-0.5">Recovery Stories</p>
        </div>
      </section>

      {/* Interactive Role Cards */}
      <section className="grid gap-4 md:grid-cols-3">
        <Link
          to="/auth?mode=signup&role=donor"
          className="group rounded-2xl bg-white p-5 border border-slate-200 space-y-2 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:border-brand-300"
        >
          <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center transition-transform group-hover:scale-110">
            <HeartHandshake className="w-5 h-5" />
          </div>
          <h2 className="font-semibold text-slate-900">Donors</h2>
          <p className="text-sm text-slate-600">
            Pledge organs as a living or deceased donor, manage availability, and get medically verified by a local
            hospital.
          </p>
        </Link>

        <Link
          to="/auth?mode=signup&role=patient"
          className="group rounded-2xl bg-white p-5 border border-slate-200 space-y-2 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:border-brand-300"
        >
          <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center transition-transform group-hover:scale-110">
            <Stethoscope className="w-5 h-5" />
          </div>
          <h2 className="font-semibold text-slate-900">Patients</h2>
          <p className="text-sm text-slate-600">
            Register your needed organ, blood type, and urgency level, and track your waitlist and match progress.
          </p>
        </Link>

        <Link
          to="/auth?mode=signup&role=hospital"
          className="group rounded-2xl bg-white p-5 border border-slate-200 space-y-2 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:border-brand-300"
        >
          <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center transition-transform group-hover:scale-110">
            <Building2 className="w-5 h-5" />
          </div>
          <h2 className="font-semibold text-slate-900">Verified Hospitals</h2>
          <p className="text-sm text-slate-600">
            Hospitals undergo admin verification before verifying medical profiles and coordinating compatible matches.
          </p>
        </Link>
      </section>

      {/* Interactive Blood-Type Compatibility Explorer */}
      <section className="rounded-3xl bg-white border border-slate-200 p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2">
          <Droplets className="w-5 h-5 text-rose-600" />
          <h2 className="text-lg font-bold text-slate-900">Interactive ABO Blood Compatibility Checker</h2>
        </div>
        <p className="text-xs text-slate-600">
          Test how our matching engine evaluates blood-type compatibility between a donor and a recipient.
        </p>

        <div className="grid gap-4 md:grid-cols-3 items-center">
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Donor Blood Type</span>
            <div className="flex flex-wrap gap-1.5">
              {BLOOD_TYPES.map((bt) => (
                <button
                  key={bt}
                  type="button"
                  onClick={() => setCheckDonorBlood(bt)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                    checkDonorBlood === bt
                      ? 'bg-brand-700 text-white border-brand-700 scale-105'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {bt}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Recipient Blood Type</span>
            <div className="flex flex-wrap gap-1.5">
              {BLOOD_TYPES.map((bt) => (
                <button
                  key={bt}
                  type="button"
                  onClick={() => setCheckPatientBlood(bt)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                    checkPatientBlood === bt
                      ? 'bg-slate-900 text-white border-slate-900 scale-105'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {bt}
                </button>
              ))}
            </div>
          </div>

          <div
            className={`rounded-2xl p-4 border transition-all duration-300 ${
              compatible ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm">
              {compatible ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span className="text-emerald-900">Compatible Match</span>
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 text-rose-600" />
                  <span className="text-rose-900">Incompatible ABO/Rh</span>
                </>
              )}
            </div>
            <p className="text-xs mt-1 text-slate-700">
              {checkDonorBlood} donor → {checkPatientBlood} recipient:{' '}
              {compatible
                ? checkDonorBlood === checkPatientBlood
                  ? 'Exact blood-type match (highest ABO score).'
                  : 'Compatible via ABO/Rh donor rules.'
                : 'Hospitals will look for another compatible donor.'}
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-lg">
            <Sparkles className="w-5 h-5 text-brand-700" />
            <h2>Recovery Stories & Updates</h2>
          </div>
        </div>

        {stories.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-6 text-sm text-slate-600">
            Recovery stories, patient photo slideshows, and interview videos published by the Life-Saver team will
            appear here.
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {stories.map((story) => (
              <StoryCard key={story.id} story={story} />
            ))}
          </div>
        )}
      </section>

      <section id="donate-section" className="scroll-mt-20 rounded-3xl bg-white border border-slate-200 p-6 md:p-8 space-y-5">
        <div className="space-y-1.5 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 text-brand-800 px-3 py-1 text-xs font-semibold">
            <HeartHandshake className="w-3.5 h-3.5" />
            Financial Support & Sponsorship
          </span>
          <h2 className="text-xl md:text-2xl font-bold text-slate-900">
            Can’t donate an organ? You can still save a life.
          </h2>
          <p className="text-sm text-slate-600">
            Your financial contribution helps cover donor travel, post-transplant recovery welfare, and urgent patient
            support through our verified hospital network.
          </p>
        </div>

        {donationNotice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-medium text-emerald-900">
            {donationNotice}
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-2">Choose Support Amount (USD)</label>
              <div className="flex flex-wrap gap-2">
                {[10, 25, 50, 100, 250].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDonationAmount(amt)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold border transition ${
                      donationAmount === amt
                        ? 'bg-brand-700 text-white border-brand-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    ${amt}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  value={donationAmount}
                  onChange={(e) => setDonationAmount(Math.max(1, Number(e.target.value)))}
                  className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  aria-label="Custom USD amount"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Where should this help?</label>
              <select
                value={donationCause}
                onChange={(e) => setDonationCause(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                <option value="general_welfare">Where Needed Most (Life-Saver Welfare Fund)</option>
                <option value="donor_travel">Donor Travel & Recovery Facilitation</option>
                <option value="patient_support">Urgent Patient Treatment Support</option>
                <option value="medical_equipment">Hospital Logistics & Cold-Chain Support</option>
              </select>
            </div>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                placeholder="Your Name (optional)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                value={donorEmail}
                onChange={(e) => setDonorEmail(e.target.value)}
                placeholder="Email for receipt (optional)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={donationMsg}
              onChange={(e) => setDonationMsg(e.target.value)}
              placeholder="Optional note of encouragement for patients & donors..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={donating || donationAmount < 1}
              onClick={async () => {
                setDonating(true);
                setDonationNotice(null);
                const redirectUrl = `${window.location.origin}${window.location.pathname}`;
                const { data, error } = await supabase.functions.invoke('paypal-pay', {
                  body: {
                    action: 'donate-initiate',
                    amountUsd: donationAmount,
                    cause: donationCause,
                    donorName,
                    donorEmail,
                    message: donationMsg,
                    redirectUrl,
                  },
                });
                setDonating(false);
                if (error || !data?.link) {
                  setDonationNotice(error?.message || data?.error || 'Could not start PayPal donation.');
                  return;
                }
                window.location.href = data.link;
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0070ba] text-white text-sm font-bold hover:bg-[#005ea6] disabled:opacity-50 transition"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M7.076 21.337H2.47a.641.641 0 0 1-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106zm14.146-14.42a3.35 3.35 0 0 0-.607-.541c-.013.076-.026.175-.041.254-.93 4.778-4.005 7.201-9.138 7.201h-2.19a.563.563 0 0 0-.556.479l-1.187 7.527h-.506l-.24 1.516a.56.56 0 0 0 .554.647h3.882c.46 0 .85-.334.922-.788.06-.26.76-4.852.816-5.09a.932.932 0 0 1 .923-.788h.58c3.76 0 6.705-1.528 7.565-5.946.36-1.847.174-3.388-.777-4.471z" />
              </svg>
              <span>{donating ? 'Connecting PayPal...' : `Donate $${donationAmount} via PayPal (Visa / Mastercard)`}</span>
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-6 border border-slate-200 space-y-4">
        <div className="flex items-center gap-2 text-slate-900 font-semibold">
          <ShieldCheck className="w-5 h-5 text-brand-700" />
          <h2>Active Supported Countries ({countries.length})</h2>
        </div>
        <p className="text-sm text-slate-600">
          Registration is open in participating regions where hospital-coordinated matching is supported.
        </p>
        <div className="flex flex-wrap gap-2">
          {countries.map((c) => (
            <span
              key={c.code}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
            >
              <span className="font-mono text-slate-500">{c.code}</span>
              {c.name}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
