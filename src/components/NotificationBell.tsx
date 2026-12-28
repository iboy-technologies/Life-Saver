import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext';
import { supabase } from '../lib/supabase';
import type { AppNotification, NotificationCategory } from '../types/database';

const CATEGORY_STYLES: Record<NotificationCategory, string> = {
  urgent: 'bg-rose-100 text-rose-800',
  match_update: 'bg-teal-100 text-teal-800',
  policy: 'bg-indigo-100 text-indigo-800',
  hospital_message: 'bg-amber-100 text-amber-800',
  update: 'bg-slate-100 text-slate-700',
};

export function NotificationBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30);
    if (data) setItems(data as AppNotification[]);
  }, [user]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  if (!user) return null;

  const unreadCount = items.filter((n) => !(n.read_by || []).includes(user.id)).length;

  const markRead = async (n: AppNotification) => {
    if ((n.read_by || []).includes(user.id)) return;
    const updated = [...(n.read_by || []), user.id];
    await supabase.from('notifications').update({ read_by: updated }).eq('id', n.id);
    setItems((prev) => prev.map((item) => (item.id === n.id ? { ...item, read_by: updated } : item)));
  };

  const markAllRead = async () => {
    const unread = items.filter((n) => !(n.read_by || []).includes(user.id));
    await Promise.all(
      unread.map((n) =>
        supabase
          .from('notifications')
          .update({ read_by: [...(n.read_by || []), user.id] })
          .eq('id', n.id)
      )
    );
    setItems((prev) =>
      prev.map((n) => ((n.read_by || []).includes(user.id) ? n : { ...n, read_by: [...(n.read_by || []), user.id] }))
    );
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          loadNotifications();
        }}
        className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition"
        aria-label="Notifications"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center px-1">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed md:absolute right-3 md:right-0 top-16 md:top-12 w-[calc(100vw-1.5rem)] max-w-sm rounded-2xl bg-white border border-slate-200 shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Alerts & Inbox</span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all read
                </button>
              )}
              <button type="button" onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {items.length === 0 ? (
              <p className="p-4 text-xs text-slate-500 text-center">No notifications yet.</p>
            ) : (
              items.map((n) => {
                const isRead = (n.read_by || []).includes(user.id);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => markRead(n)}
                    className={`w-full text-left p-3.5 space-y-1 hover:bg-slate-50 transition ${
                      isRead ? 'opacity-75' : 'bg-brand-50/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${CATEGORY_STYLES[n.category]}`}>
                        {n.category.replace('_', ' ')}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(n.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                    <p className="text-xs text-slate-600">{n.body}</p>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
