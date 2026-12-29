import { useEffect, useState } from 'react';
import { Building2, ExternalLink, Handshake, Users } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Hospital, Partner, PartnerCategory, TeamMember } from '../types/database';

const CATEGORY_LABELS: Record<PartnerCategory, string> = {
  ministry: 'Ministries & Regulators',
  hospital: 'Partner Hospitals',
  ngo: 'NGOs & Collaborators',
  supporter: 'Supporters & Sponsors',
};

export function TeamPartnersPage() {
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [verifiedHospitals, setVerifiedHospitals] = useState<Hospital[]>([]);
  const [filter, setFilter] = useState<'all' | PartnerCategory>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    Promise.all([
      supabase.from('team_members').select('*').eq('is_active', true).order('display_order'),
      supabase.from('partners').select('*').eq('is_active', true).order('name'),
      supabase.from('hospitals').select('*').eq('verification_status', 'verified').order('name'),
    ]).then(([tRes, pRes, hRes]) => {
      if (tRes.data) setTeam(tRes.data as TeamMember[]);
      if (pRes.data) setPartners(pRes.data as Partner[]);
      if (hRes.data) setVerifiedHospitals(hRes.data as Hospital[]);
      setLoading(false);
    });
  }, []);

  const filteredPartners = filter === 'all' ? partners : partners.filter((p) => p.category === filter);

  return (
    <div className="space-y-10">
      <section className="rounded-3xl bg-gradient-to-br from-slate-900 to-brand-900 text-white p-6 md:p-10 space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
          <Users className="w-3.5 h-3.5" />
          People & Collaborators
        </span>
        <h1 className="text-2xl md:text-3xl font-bold">Life-Saver Team & Partners</h1>
        <p className="text-sm text-slate-200 max-w-2xl">
          Meet the coordinators, clinicians, and technologists behind Life-Saver, along with our verified partner
          hospitals, ministries, and supporting organizations.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Our Team</h2>
        {loading ? (
          <p className="text-sm text-slate-500">Loading team...</p>
        ) : team.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-6 text-sm text-slate-600">
            Team member profiles added by Admin will appear here.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            {team.map((member) => (
              <div
                key={member.id}
                className="group rounded-2xl bg-white border border-slate-200 overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
              >
                {member.photo_url ? (
                  <div className="overflow-hidden h-48">
                    <img
                      src={member.photo_url}
                      alt={member.full_name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                ) : (
                  <div className="w-full h-48 bg-brand-50 flex items-center justify-center text-brand-700 font-bold text-2xl">
                    {member.full_name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="p-4 space-y-1">
                  <h3 className="font-semibold text-slate-900">{member.full_name}</h3>
                  <p className="text-xs font-medium text-brand-700">{member.role_title}</p>
                  <p className="text-xs text-slate-600 pt-1 leading-relaxed">{member.bio}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Handshake className="w-5 h-5 text-brand-700" />
            <h2 className="text-xl font-bold text-slate-900">Partners, Ministries & Supporters</h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['all', 'ministry', 'hospital', 'ngo', 'supporter'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                  filter === cat
                    ? 'bg-brand-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cat === 'all' ? 'All' : CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>

        {filteredPartners.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-6 text-sm text-slate-600">
            No partners listed in this category yet.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            {filteredPartners.map((p) => (
              <div key={p.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center gap-3">
                  {p.logo_url ? (
                    <img src={p.logo_url} alt={p.name} className="w-12 h-12 rounded-xl object-contain bg-slate-50 p-1" />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center font-bold">
                      {p.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h3 className="font-semibold text-slate-900 text-sm">{p.name}</h3>
                    <span className="text-[11px] text-brand-700 font-medium">{CATEGORY_LABELS[p.category]}</span>
                  </div>
                </div>
                {p.description && <p className="text-xs text-slate-600 leading-relaxed">{p.description}</p>}
                {p.website_url && (
                  <a
                    href={p.website_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                  >
                    Visit website <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-brand-700" />
          <h2 className="text-xl font-bold text-slate-900">Verified Network Hospitals ({verifiedHospitals.length})</h2>
        </div>
        {verifiedHospitals.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-6 text-sm text-slate-600">
            Verified transplant hospitals will automatically appear here once approved.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {verifiedHospitals.map((h) => (
              <div key={h.id} className="rounded-xl bg-white border border-slate-200 p-4 space-y-1">
                <p className="font-semibold text-slate-900 text-sm">{h.name}</p>
                <p className="text-xs text-slate-600">
                  {h.city}, {h.country_code}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
