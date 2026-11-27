import { useEffect, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '@/db/supabase';
import { isFastApiPrimary } from '@/db/fastapi';
import type { RealtimeChannel } from '@supabase/supabase-js';

interface UseRealtimeOptions {
  table: string;
  event?: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  filter?: string;
  onInsert?: (payload: any) => void;
  onUpdate?: (payload: any) => void;
  onDelete?: (payload: any) => void;
  onChange?: (payload: any) => void;
}

/**
 * Custom hook for Supabase Realtime subscriptions
 * Automatically handles subscription lifecycle and cleanup
 */
export function useRealtime({
  table,
  event = '*',
  filter,
  onInsert,
  onUpdate,
  onDelete,
  onChange,
}: UseRealtimeOptions) {
  const channelRef = useRef<RealtimeChannel | null>(null);
  const handlersRef = useRef({ onInsert, onUpdate, onDelete, onChange });
  handlersRef.current = { onInsert, onUpdate, onDelete, onChange };

  useEffect(() => {
    const isDemo = localStorage.getItem('smartfarm_demo_mode') === 'true';
    if (!isSupabaseConfigured || isFastApiPrimary || isDemo) {
      return;
    }

    const channelName = `${table}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const channel = supabase.channel(channelName);

    const config: any = {
      event,
      schema: 'public',
      table,
    };

    if (filter && !filter.includes('demo-user')) {
      config.filter = filter;
    }

    channel.on('postgres_changes', config, (payload) => {
      const { onInsert: ins, onUpdate: upd, onDelete: del, onChange: chg } = handlersRef.current;

      if (payload.eventType === 'INSERT' && ins) {
        ins(payload.new);
      } else if (payload.eventType === 'UPDATE' && upd) {
        upd(payload.new);
      } else if (payload.eventType === 'DELETE' && del) {
        del(payload.old);
      }

      if (chg) {
        chg(payload);
      }
    });

    channel.subscribe((status) => {
      if (status === 'CHANNEL_ERROR') {
        console.warn(`Realtime subscription warning for ${table}:`, status);
      }
    });

    channelRef.current = channel;

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [table, event, filter]);

  return channelRef.current;
}

/**
 * Hook for subscribing to multiple tables
 */
export function useRealtimeMultiple(subscriptions: UseRealtimeOptions[]) {
  const channelsRef = useRef<RealtimeChannel[]>([]);

  useEffect(() => {
    const isDemo = localStorage.getItem('smartfarm_demo_mode') === 'true';
    if (!isSupabaseConfigured || isFastApiPrimary || isDemo) {
      return;
    }

    const channels: RealtimeChannel[] = [];

    subscriptions.forEach((sub, index) => {
      const channelName = `${sub.table}-${index}-${Date.now()}`;
      const channel = supabase.channel(channelName);

      const config: any = {
        event: sub.event || '*',
        schema: 'public',
        table: sub.table,
      };

      if (sub.filter && !sub.filter.includes('demo-user')) {
        config.filter = sub.filter;
      }

      channel.on('postgres_changes', config, (payload) => {
        if (payload.eventType === 'INSERT' && sub.onInsert) {
          sub.onInsert(payload.new);
        } else if (payload.eventType === 'UPDATE' && sub.onUpdate) {
          sub.onUpdate(payload.new);
        } else if (payload.eventType === 'DELETE' && sub.onDelete) {
          sub.onDelete(payload.old);
        }

        if (sub.onChange) {
          sub.onChange(payload);
        }
      });

      channel.subscribe();
      channels.push(channel);
    });

    channelsRef.current = channels;

    return () => {
      channelsRef.current.forEach((channel) => {
        supabase.removeChannel(channel);
      });
      channelsRef.current = [];
    };
  }, [subscriptions]);

  return channelsRef.current;
}
