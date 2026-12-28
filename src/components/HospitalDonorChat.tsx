import React, { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext';
import { supabase } from '../lib/supabase';
import type { DirectMessage } from '../types/database';

interface ChatProps {
  peerId: string;
  peerLabel: string;
  matchId?: string;
}

export function HospitalDonorChat({ peerId, peerLabel, matchId }: ChatProps) {
  const { user, profile } = useAuth();
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const loadMessages = useCallback(async () => {
    if (!user || !peerId) return;
    const { data } = await supabase
      .from('messages')
      .select('*')
      .or(`and(sender_id.eq.${user.id},recipient_id.eq.${peerId}),and(sender_id.eq.${peerId},recipient_id.eq.${user.id})`)
      .order('created_at', { ascending: true });

    if (data) setMessages(data as DirectMessage[]);
  }, [user, peerId]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !text.trim()) return;
    setSending(true);
    const body = text.trim();
    const { error } = await supabase.from('messages').insert({
      sender_id: user.id,
      recipient_id: peerId,
      match_id: matchId || null,
      body,
    });

    if (!error) {
      await supabase.from('notifications').insert({
        recipient_id: peerId,
        sender_id: user.id,
        category: 'hospital_message',
        title: `New message from ${profile?.full_name || 'Coordinator'}`,
        body: body.slice(0, 120),
      });
      setText('');
      await loadMessages();
    }
    setSending(false);
  };

  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <MessageSquare className="w-4 h-4 text-brand-700" />
        <span>Messages with {peerLabel}</span>
      </div>

      <div className="max-h-56 overflow-y-auto space-y-2 rounded-xl bg-slate-50 p-3">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-4">No messages yet. Start the conversation below.</p>
        ) : (
          messages.map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <div
                key={m.id}
                className={`max-w-[85%] rounded-xl px-3 py-2 text-xs ${
                  mine ? 'ml-auto bg-brand-700 text-white' : 'bg-white border border-slate-200 text-slate-800'
                }`}
              >
                <p>{m.body}</p>
                <p className={`text-[10px] mt-1 ${mine ? 'text-teal-100' : 'text-slate-400'}`}>
                  {new Date(m.created_at).toLocaleString()}
                </p>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={sendMessage} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a message..."
          className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-brand-600 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-brand-700 text-white text-xs font-semibold hover:bg-brand-800 disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          Send
        </button>
      </form>
    </div>
  );
}
