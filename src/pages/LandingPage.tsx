import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Globe2,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { FALLBACK_COUNTRIES } from '../lib/countries';
import type { RecoveryStory, SupportedCountry } from '../types/database';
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
  }, []);

  return (
    <div className="space-y-10">
      <section className="rounded-3xl bg-gradient-to-br from-brand-700 to-teal-900 text-white p-6 md:p-12 shadow-sm">
        <div className="max-w-2xl space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
            <Globe2 className="w-3.5 h-3.5" />
            Global Hospital-Verified Organ Network
          </span>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
            Connecting organ donors, patients, and verified hospitals.
          </h1>
          <p className="text-teal-100 text-sm md:text-base leading-relaxed">
            Life-Saver streamlines organ donor pledges, patient waitlists, and hospital compatibility matching across
            participating countries—with mandatory hospital verification to keep every match safe and accountable.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            {user && profile ? (
              <Link
                to={`/${profile.role}`}
                className="px-5 py-3 rounded-xl bg-white text-brand-800 font-semibold text-sm hover:bg-teal-50 transition"
              >
                Go to my {profile.role} portal
              </Link>
            ) : (
              <>
                <Link
                  to="/auth?mode=signup&role=donor"
                  className="px-5 py-3 rounded-xl bg-white text-brand-800 font-semibold text-sm hover:bg-teal-50 transition"
                >
                  Register as Donor
                </Link>
                <Link
                  to="/auth?mode=signup&role=hospital"
                  className="px-5 py-3 rounded-xl bg-teal-600/60 border border-white/30 text-white font-semibold text-sm hover:bg-teal-600 transition"
                >
                  Hospital Onboarding
                </Link>
              </>
            )}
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

      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
            <HeartHandshake className="w-5 h-5" />
          </div>
          <h2 className="font-semibold text-slate-900">Donors</h2>
          <p className="text-sm text-slate-600">
            Pledge organs as a living or deceased donor, manage availability, and get medically verified by a local
            hospital.
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
            <Stethoscope className="w-5 h-5" />
          </div>
          <h2 className="font-semibold text-slate-900">Patients</h2>
          <p className="text-sm text-slate-600">
            Register your needed organ, blood type, and urgency level, and track your waitlist and match progress.
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <h2 className="font-semibold text-slate-900">Verified Hospitals</h2>
          <p className="text-sm text-slate-600">
            Hospitals undergo admin verification before verifying medical profiles and coordinating compatible matches.
          </p>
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
