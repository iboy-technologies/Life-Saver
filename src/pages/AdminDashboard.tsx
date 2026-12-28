import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Megaphone, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext';
import { supabase } from '../lib/supabase';
import {
  ORGANS,
  type AuditLog,
  type Donor,
  type Hospital,
  type NotificationCategory,
  type OrganMatch,
  type Partner,
  type PartnerCategory,
  type Patient,
  type RecoveryStory,
  type SupportedCountry,
  type TeamMember,
  type UserRole,
} from '../types/database';
import { VerificationBadge } from '../components/StatusBadge';

const PIE_COLORS = ['#0f766e', '#0284c7', '#d97706', '#dc2626', '#7c3aed', '#059669', '#475569'];

export function AdminDashboard() {
  const { profile } = useAuth();
  const [tab, setTab] = useState<'analytics' | 'operations' | 'broadcasts' | 'content'>('analytics');

  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [donors, setDonors] = useState<Donor[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [matches, setMatches] = useState<OrganMatch[]>([]);
  const [countries, setCountries] = useState<SupportedCountry[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [stories, setStories] = useState<RecoveryStory[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Activity filter
  const [logSearch, setLogSearch] = useState('');

  // Add Country form
  const [newCountryCode, setNewCountryCode] = useState('');
  const [newCountryName, setNewCountryName] = useState('');
  const [newCountryMinAge, setNewCountryMinAge] = useState(18);

  // Broadcast form
  const [targetRole, setTargetRole] = useState<'all' | UserRole>('all');
  const [category, setCategory] = useState<NotificationCategory>('policy');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');

  // Story form
  const [storyTitle, setStoryTitle] = useState('');
  const [storyPatient, setStoryPatient] = useState('');
  const [storyOrgan, setStoryOrgan] = useState('Kidney');
  const [storyCountry, setStoryCountry] = useState('UG');
  const [storyText, setStoryText] = useState('');
  const [storyPhotos, setStoryPhotos] = useState<string[]>([]);
  const [storyVideoUrl, setStoryVideoUrl] = useState('');
  const [storyConsent, setStoryConsent] = useState(false);

  // Team form
  const [teamName, setTeamName] = useState('');
  const [teamRole, setTeamRole] = useState('');
  const [teamBio, setTeamBio] = useState('');
  const [teamPhoto, setTeamPhoto] = useState('');

  // Partner form
  const [partnerName, setPartnerName] = useState('');
  const [partnerCat, setPartnerCat] = useState<PartnerCategory>('ministry');
  const [partnerCountry, setPartnerCountry] = useState('UG');
  const [partnerDesc, setPartnerDesc] = useState('');
  const [partnerLogo, setPartnerLogo] = useState('');
  const [partnerWeb, setPartnerWeb] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    const [hRes, dRes, pRes, mRes, cRes, lRes, sRes, tRes, ptRes] = await Promise.all([
      supabase.from('hospitals').select('*').order('created_at', { ascending: false }),
      supabase.from('donors').select('*, profiles(*)'),
      supabase.from('patients').select('*, profiles(*)'),
      supabase.from('matches').select('*').order('created_at', { ascending: false }),
      supabase.from('supported_countries').select('*').order('name'),
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('recovery_stories').select('*').order('created_at', { ascending: false }),
      supabase.from('team_members').select('*').order('display_order'),
      supabase.from('partners').select('*').order('name'),
    ]);

    if (hRes.data) setHospitals(hRes.data as Hospital[]);
    if (dRes.data) setDonors(dRes.data as Donor[]);
    if (pRes.data) setPatients(pRes.data as Patient[]);
    if (mRes.data) setMatches(mRes.data as OrganMatch[]);
    if (cRes.data) setCountries(cRes.data as SupportedCountry[]);
    if (lRes.data) setLogs(lRes.data as AuditLog[]);
    if (sRes.data) setStories(sRes.data as RecoveryStory[]);
    if (tRes.data) setTeam(tRes.data as TeamMember[]);
    if (ptRes.data) setPartners(ptRes.data as Partner[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const roleChartData = useMemo(
    () => [
      {
        name: 'Donors',
        Verified: donors.filter((d) => d.verification_status === 'verified').length,
        Pending: donors.filter((d) => d.verification_status === 'pending').length,
      },
      {
        name: 'Patients',
        Verified: patients.filter((p) => p.verification_status === 'verified').length,
        Pending: patients.filter((p) => p.verification_status === 'pending').length,
      },
      {
        name: 'Hospitals',
        Verified: hospitals.filter((h) => h.verification_status === 'verified').length,
        Pending: hospitals.filter((h) => h.verification_status === 'pending').length,
      },
    ],
    [donors, patients, hospitals]
  );

  const organChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of patients) {
      counts[p.organ_needed] = (counts[p.organ_needed] || 0) + 1;
    }
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [patients]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) => l.action.toLowerCase().includes(q) || l.target_type.toLowerCase().includes(q)
    );
  }, [logs, logSearch]);

  const exportLogsCsv = () => {
    const rows = [
      ['id', 'action', 'target_type', 'target_id', 'created_at'],
      ...filteredLogs.map((l) => [l.id, l.action, l.target_type, l.target_id, l.created_at]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `life-saver-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const uploadMediaFile = async (file: File, folder: string): Promise<string | null> => {
    const ext = file.name.split('.').pop() || 'bin';
    const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage.from('public-media').upload(path, file);
    if (error) {
      setFeedback(`Upload failed: ${error.message}`);
      return null;
    }
    const { data } = supabase.storage.from('public-media').getPublicUrl(path);
    return data.publicUrl;
  };

  const setHospitalStatus = async (h: Hospital, status: 'verified' | 'rejected') => {
    if (!profile) return;
    await supabase
      .from('hospitals')
      .update({
        verification_status: status,
        verified_by: profile.id,
        verified_at: new Date().toISOString(),
      })
      .eq('id', h.id);

    await Promise.all([
      supabase.from('audit_logs').insert({
        actor_id: profile.id,
        action: `hospital_${status}`,
        target_type: 'hospitals',
        target_id: h.id,
      }),
      supabase.from('notifications').insert({
        recipient_id: h.owner_id,
        sender_id: profile.id,
        category: 'update',
        title: `Hospital Application ${status}`,
        body: `${h.name} has been ${status} by platform administration.`,
      }),
    ]);

    loadData();
  };

  const toggleCountry = async (country: SupportedCountry) => {
    if (!profile) return;
    await supabase
      .from('supported_countries')
      .update({ is_active: !country.is_active })
      .eq('code', country.code);

    await supabase.from('audit_logs').insert({
      actor_id: profile.id,
      action: country.is_active ? 'country_disabled' : 'country_enabled',
      target_type: 'supported_countries',
      target_id: country.code,
    });
    loadData();
  };

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const { error } = await supabase.from('notifications').insert({
      target_role: targetRole,
      sender_id: profile.id,
      category,
      title: notifTitle,
      body: notifBody,
    });
    if (error) {
      setFeedback(error.message);
      return;
    }
    setNotifTitle('');
    setNotifBody('');
    setFeedback(`Broadcast sent to ${targetRole}.`);
  };

  const createStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !storyConsent) return;
    const { error } = await supabase.from('recovery_stories').insert({
      title: storyTitle,
      patient_display_name: storyPatient,
      organ: storyOrgan,
      country_code: storyCountry,
      story_text: storyText,
      photo_urls: storyPhotos,
      video_url: storyVideoUrl || null,
      consent_confirmed: storyConsent,
      is_published: true,
      created_by: profile.id,
    });
    if (error) {
      setFeedback(error.message);
      return;
    }
    setStoryTitle('');
    setStoryPatient('');
    setStoryText('');
    setStoryPhotos([]);
    setStoryVideoUrl('');
    setStoryConsent(false);
    setFeedback('Recovery story published to Home feed.');
    loadData();
  };

  const createTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('team_members').insert({
      full_name: teamName,
      role_title: teamRole,
      bio: teamBio,
      photo_url: teamPhoto || null,
      display_order: team.length,
    });
    if (error) {
      setFeedback(error.message);
      return;
    }
    setTeamName('');
    setTeamRole('');
    setTeamBio('');
    setTeamPhoto('');
    setFeedback('Team member added.');
    loadData();
  };

  const createPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('partners').insert({
      name: partnerName,
      category: partnerCat,
      country_code: partnerCountry,
      description: partnerDesc || null,
      logo_url: partnerLogo || null,
      website_url: partnerWeb || null,
    });
    if (error) {
      setFeedback(error.message);
      return;
    }
    setPartnerName('');
    setPartnerDesc('');
    setPartnerLogo('');
    setPartnerWeb('');
    setFeedback('Partner added.');
    loadData();
  };

  if (loading) return <p className="text-sm text-slate-500">Loading admin console...</p>;

  const completedTransplants = matches.filter((m) => m.status === 'completed').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Console</h1>
        <p className="text-sm text-slate-600">
          Platform analytics, hospital approvals, global broadcasts, and public content management.
        </p>
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        {(
          [
            ['analytics', 'Analytics & Logs'],
            ['operations', 'Hospitals & Countries'],
            ['broadcasts', 'Broadcast Messages'],
            ['content', 'Stories, Team & Partners'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition ${
              tab === key ? 'bg-brand-700 text-white' : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded-xl bg-brand-50 border border-brand-200 p-3 text-xs text-brand-900">{feedback}</div>
      )}

      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              ['Verified Donors', donors.filter((d) => d.verification_status === 'verified').length],
              ['Waiting Patients', patients.filter((p) => p.waitlist_status === 'waiting').length],
              ['Verified Hospitals', hospitals.filter((h) => h.verification_status === 'verified').length],
              ['Active Matches', matches.filter((m) => m.status !== 'completed' && m.status !== 'declined').length],
              ['Completed Transplants', completedTransplants],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-2xl bg-white border border-slate-200 p-4">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{val}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Registrations by Role & Verification</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={roleChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="Verified" fill="#0f766e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Pending" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Patient Waitlist by Organ</h2>
              <div className="h-64">
                {organChartData.length === 0 ? (
                  <p className="text-xs text-slate-500 pt-10 text-center">No patient waitlist data yet.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={organChartData} dataKey="value" nameKey="name" outerRadius={85} label>
                        {organChartData.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-slate-900">Activity & Audit Logs ({filteredLogs.length})</h2>
              <div className="flex items-center gap-2">
                <input
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter action or table..."
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={exportLogsCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {filteredLogs.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">No audit events recorded yet.</p>
              ) : (
                filteredLogs.map((log) => (
                  <div key={log.id} className="px-4 py-3 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-mono font-medium text-slate-800">{log.action}</span>{' '}
                      <span className="text-slate-500">
                        ({log.target_type}: {log.target_id.slice(0, 12)})
                      </span>
                    </div>
                    <span className="text-slate-400">{new Date(log.created_at).toLocaleString()}</span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {tab === 'operations' && (
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="font-semibold text-slate-900">Hospital Verification Queue ({hospitals.length})</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {hospitals.map((h) => (
                <div key={h.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 text-sm">{h.name}</span>
                    <VerificationBadge status={h.verification_status} />
                  </div>
                  <p className="text-xs text-slate-600">
                    License: {h.license_number} · {h.city}, {h.country_code}
                  </p>
                  {h.verification_status === 'pending' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={() => setHospitalStatus(h, 'verified')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                      >
                        Approve Hospital
                      </button>
                      <button
                        onClick={() => setHospitalStatus(h, 'rejected')}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                  {h.verification_status === 'verified' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={() => setHospitalStatus(h, 'rejected')}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium"
                      >
                        Terminate Hospital
                      </button>
                    </div>
                  )}
                  {h.verification_status === 'rejected' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={() => setHospitalStatus(h, 'verified')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                      >
                        Re-approve Hospital
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="font-semibold text-slate-900">Supported Countries ({countries.length})</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!profile) return;
                const code = newCountryCode.trim().toUpperCase();
                if (code.length !== 2 || !newCountryName.trim()) {
                  setFeedback('Country code must be 2 letters (e.g. TZ) and name is required.');
                  return;
                }
                const { error } = await supabase.from('supported_countries').upsert(
                  {
                    code,
                    name: newCountryName.trim(),
                    min_donor_age: newCountryMinAge,
                    is_active: true,
                    allows_living_donation: true,
                    allows_deceased_donation: true,
                  },
                  { onConflict: 'code' }
                );
                if (error) {
                  setFeedback(error.message);
                  return;
                }
                await supabase.from('audit_logs').insert({
                  actor_id: profile.id,
                  action: 'country_added',
                  target_type: 'supported_countries',
                  target_id: code,
                });
                setNewCountryCode('');
                setNewCountryName('');
                setNewCountryMinAge(18);
                setFeedback(`Added ${code} to supported countries.`);
                loadData();
              }}
              className="flex flex-wrap gap-2 bg-white rounded-2xl border border-slate-200 p-4 text-xs"
            >
              <input
                required
                maxLength={2}
                value={newCountryCode}
                onChange={(e) => setNewCountryCode(e.target.value.toUpperCase())}
                placeholder="Code (e.g. TZ)"
                className="w-28 rounded-lg border border-slate-300 px-3 py-2 uppercase"
              />
              <input
                required
                value={newCountryName}
                onChange={(e) => setNewCountryName(e.target.value)}
                placeholder="Country Name (e.g. Tanzania)"
                className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-3 py-2"
              />
              <input
                type="number"
                min={16}
                max={30}
                value={newCountryMinAge}
                onChange={(e) => setNewCountryMinAge(Number(e.target.value))}
                placeholder="Min age"
                className="w-24 rounded-lg border border-slate-300 px-3 py-2"
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-brand-700 text-white font-semibold">
                Add Country
              </button>
            </form>

            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
              {countries.map((c) => (
                <div
                  key={c.code}
                  className="rounded-xl bg-white border border-slate-200 px-4 py-3 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {c.name} <span className="text-xs font-mono text-slate-400">({c.code})</span>
                    </p>
                    <p className="text-xs text-slate-500">Min age {c.min_donor_age}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => toggleCountry(c)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        c.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {c.is_active ? 'Active' : 'Disabled'}
                    </button>
                    <button
                      type="button"
                      title="Remove country"
                      onClick={async () => {
                        const { error } = await supabase.from('supported_countries').delete().eq('code', c.code);
                        if (error) {
                          setFeedback(`Cannot remove ${c.code}: ${error.message} (disable it instead if users reference it).`);
                          return;
                        }
                        if (profile) {
                          await supabase.from('audit_logs').insert({
                            actor_id: profile.id,
                            action: 'country_removed',
                            target_type: 'supported_countries',
                            target_id: c.code,
                          });
                        }
                        loadData();
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'broadcasts' && (
        <form onSubmit={sendBroadcast} className="max-w-xl bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <Megaphone className="w-5 h-5 text-brand-700" />
            <h2>Send Platform Notification</h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Audience</label>
              <select
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value as 'all' | UserRole)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="all">Global (Everyone)</option>
                <option value="donor">All Donors</option>
                <option value="patient">All Patients</option>
                <option value="hospital">All Hospitals</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as NotificationCategory)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="policy">Policy / Terms</option>
                <option value="update">Platform Update / News</option>
                <option value="urgent">Urgent Alert</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
            <input
              required
              value={notifTitle}
              onChange={(e) => setNotifTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              placeholder="Updated Donor Welfare Policy"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Message</label>
            <textarea
              required
              rows={4}
              value={notifBody}
              onChange={(e) => setNotifBody(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              placeholder="Write your announcement..."
            />
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-brand-700 text-white text-sm font-semibold hover:bg-brand-800"
          >
            Send Broadcast
          </button>
        </form>
      )}

      {tab === 'content' && (
        <div className="space-y-8">
          <form onSubmit={createStory} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="font-semibold text-slate-900">Publish Recovery Story (Home Feed)</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                value={storyTitle}
                onChange={(e) => setStoryTitle(e.target.value)}
                placeholder="Story Title"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                value={storyPatient}
                onChange={(e) => setStoryPatient(e.target.value)}
                placeholder="Patient Display Name (e.g. Samuel K., 6 months post-op)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={storyOrgan}
                onChange={(e) => setStoryOrgan(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {ORGANS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
              <select
                value={storyCountry}
                onChange={(e) => setStoryCountry(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              required
              rows={3}
              value={storyText}
              onChange={(e) => setStoryText(e.target.value)}
              placeholder="Patient recovery journey..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 p-3 cursor-pointer">
                <Upload className="w-4 h-4 text-brand-700" />
                <span>Upload Slideshow Photos ({storyPhotos.length} added)</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={async (e) => {
                    const files = Array.from(e.target.files || []);
                    for (const f of files) {
                      const url = await uploadMediaFile(f, 'stories');
                      if (url) setStoryPhotos((prev) => [...prev, url]);
                    }
                  }}
                />
              </label>
              <input
                value={storyVideoUrl}
                onChange={(e) => setStoryVideoUrl(e.target.value)}
                placeholder="Interview Video URL (YouTube or MP4)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={storyConsent}
                onChange={(e) => setStoryConsent(e.target.checked)}
                required
              />
              Patient media consent confirmed for public sharing
            </label>
            <button type="submit" className="px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-semibold">
              Publish Story
            </button>

            {stories.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                {stories.map((s) => (
                  <div key={s.id} className="flex items-center justify-between text-xs">
                    <span>
                      <strong>{s.title}</strong> ({s.organ})
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await supabase.from('recovery_stories').delete().eq('id', s.id);
                        loadData();
                      }}
                      className="text-rose-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>

          <div className="grid gap-6 md:grid-cols-2">
            <form onSubmit={createTeamMember} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="font-semibold text-slate-900">Add Team Member</h2>
              <input
                required
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Full Name"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                value={teamRole}
                onChange={(e) => setTeamRole(e.target.value)}
                placeholder="Role / Title"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <textarea
                required
                rows={2}
                value={teamBio}
                onChange={(e) => setTeamBio(e.target.value)}
                placeholder="Short Bio"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 p-2.5 text-xs cursor-pointer">
                <Upload className="w-4 h-4 text-brand-700" />
                <span>{teamPhoto ? 'Photo uploaded' : 'Upload Team Photo (optional)'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const url = await uploadMediaFile(file, 'team');
                      if (url) setTeamPhoto(url);
                    }
                  }}
                />
              </label>
              <button type="submit" className="px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-semibold">
                Add Team Member
              </button>

              {team.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  {team.map((m) => (
                    <div key={m.id} className="flex items-center justify-between text-xs">
                      <span>
                        <strong>{m.full_name}</strong> · {m.role_title}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await supabase.from('team_members').delete().eq('id', m.id);
                          loadData();
                        }}
                        className="text-rose-600 hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </form>

            <form onSubmit={createPartner} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="font-semibold text-slate-900">Add Partner / Ministry / Supporter</h2>
              <input
                required
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
                placeholder="Organization Name"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={partnerCat}
                  onChange={(e) => setPartnerCat(e.target.value as PartnerCategory)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="ministry">Ministry / Regulator</option>
                  <option value="hospital">Partner Hospital</option>
                  <option value="ngo">NGO / Collaborator</option>
                  <option value="supporter">Supporter / Sponsor</option>
                </select>
                <select
                  value={partnerCountry}
                  onChange={(e) => setPartnerCountry(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                value={partnerWeb}
                onChange={(e) => setPartnerWeb(e.target.value)}
                placeholder="Website URL (optional)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                value={partnerDesc}
                onChange={(e) => setPartnerDesc(e.target.value)}
                placeholder="Collaboration details"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 p-2.5 text-xs cursor-pointer">
                <Upload className="w-4 h-4 text-brand-700" />
                <span>{partnerLogo ? 'Logo uploaded' : 'Upload Logo (optional)'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const url = await uploadMediaFile(file, 'partners');
                      if (url) setPartnerLogo(url);
                    }
                  }}
                />
              </label>
              <button type="submit" className="px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-semibold">
                Add Partner
              </button>

              {partners.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  {partners.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-xs">
                      <span>
                        <strong>{p.name}</strong> ({p.category})
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await supabase.from('partners').delete().eq('id', p.id);
                          loadData();
                        }}
                        className="text-rose-600 hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
