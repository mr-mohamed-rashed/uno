import { createClient, SupabaseClient, RealtimeChannel } from '@supabase/supabase-js';

export interface CafePeer {
  id: string;
  username: string;
  avatar: string;
  isHost?: boolean;
  joinedAt: number;
}

export interface CafeBotProfile {
  id: string;
  username: string;
  avatar: string;
  isBot: true;
}

export const REALISTIC_BOT_PROFILES: Array<{ username: string; avatar: string }> = [
  { username: 'أحمد_المصري', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Ahmed99' },
  { username: 'سارة_كامل', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Sara77' },
  { username: 'كريم_نجم', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Karim55' },
  { username: 'نور_الهدى', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Nour44' },
  { username: 'يوسف_عادل', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Youssef33' },
  { username: 'مريم_طارق', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Mariam22' },
  { username: 'عمر_فارس', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Omar11' },
  { username: 'ليلى_حسن', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Laila88' },
];

export function pickRealisticBots(count: number, excludeName?: string): CafeBotProfile[] {
  const pool = REALISTIC_BOT_PROFILES.filter((b) => b.username !== excludeName);
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.max(0, count)).map((b, idx) => ({
    id: `npc-${Date.now().toString(36)}-${idx}`,
    username: b.username,
    avatar: b.avatar,
    isBot: true,
  }));
}

export function getOrCreateGuestIdentity(
  queryUserId?: string | null,
  queryUsername?: string | null,
  queryAvatar?: string | null
): { id: string; username: string; avatar: string; isGuest: boolean } {
  if (queryUserId) {
    return {
      id: queryUserId,
      username: queryUsername || `Player_${Math.floor(1000 + Math.random() * 9000)}`,
      avatar: queryAvatar || '',
      isGuest: queryUserId.startsWith('guest-'),
    };
  }
  if (typeof window !== 'undefined') {
    try {
      let id = localStorage.getItem('mgp_guest_id');
      let username = localStorage.getItem('mgp_guest_name');
      if (!id) {
        id = `guest-${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem('mgp_guest_id', id);
      }
      if (!username) {
        username = `Player_${Math.floor(1000 + Math.random() * 9000)}`;
        localStorage.setItem('mgp_guest_name', username);
      }
      return { id, username: queryUsername || username, avatar: queryAvatar || '', isGuest: true };
    } catch {}
  }
  return {
    id: `guest-${Math.random().toString(36).slice(2, 10)}`,
    username: queryUsername || `Player_${Math.floor(1000 + Math.random() * 9000)}`,
    avatar: queryAvatar || '',
    isGuest: true,
  };
}

export function generateShortCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
  return code;
}

let cachedClient: SupabaseClient | null = null;

export function getCafeSupabaseClient(): SupabaseClient | null {
  if (cachedClient) return cachedClient;
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  if (!url || !key || !url.startsWith('http') || key.includes('placeholder')) return null;
  try {
    cachedClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 15 } },
    });
    return cachedClient;
  } catch {
    return null;
  }
}

export async function saveCafeInvite(opts: {
  code: string;
  gameKey: string;
  roomName: string;
  hostId: string;
  hostName: string;
  hostAvatar?: string;
  stake?: number;
  maxPlayers?: number;
}): Promise<void> {
  const client = getCafeSupabaseClient();
  if (!client) return;
  try {
    await client.from('game_invites').upsert({
      code: opts.code,
      room_id: opts.code,
      game_key: opts.gameKey,
      room_name: opts.roomName,
      host_id: opts.hostId,
      host_name: opts.hostName,
      host_avatar: opts.hostAvatar || '',
      stake: opts.stake ?? 50,
      max_players: opts.maxPlayers ?? 4,
      status: 'active',
      expires_at: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
    });
  } catch {}
  try {
    await client.from('game_rooms').upsert({
      id: opts.code,
      game_key: opts.gameKey,
      name: opts.roomName,
      host_id: opts.hostId,
      host_name: opts.hostName,
      host_avatar: opts.hostAvatar || '',
      stake: opts.stake ?? 50,
      max_players: opts.maxPlayers ?? 4,
      status: 'waiting',
      current_players: 1,
      is_open: true,
      updated_at: new Date().toISOString(),
    });
  } catch {}
}

export function joinCafeRoomChannel(opts: {
  gameKey: string;
  roomId: string;
  self: CafePeer;
  onPeersChange: (peers: CafePeer[]) => void;
  onEvent?: (payload: any) => void;
}): { sendEvent: (payload: any) => Promise<void>; leave: () => void } {
  const client = getCafeSupabaseClient();
  if (!client) {
    opts.onPeersChange([opts.self]);
    return { sendEvent: async () => {}, leave: () => {} };
  }

  const ch: RealtimeChannel = client.channel(`cafe-room:${opts.gameKey}:${opts.roomId}`, {
    config: { presence: { key: opts.self.id }, broadcast: { self: false } },
  });

  ch.on('presence', { event: 'sync' }, () => {
    const state = ch.presenceState() as Record<string, any[]>;
    const list: CafePeer[] = [];
    Object.values(state).forEach((arr) => {
      const p = arr?.[0];
      if (p?.id) list.push(p as CafePeer);
    });
    list.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
    opts.onPeersChange(list.length > 0 ? list : [opts.self]);
  })
    .on('broadcast', { event: 'game_event' }, ({ payload }) => {
      if (payload) opts.onEvent?.(payload);
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await ch.track(opts.self);
      }
    });

  return {
    sendEvent: async (payload: any) => {
      await ch.send({ type: 'broadcast', event: 'game_event', payload });
    },
    leave: () => {
      try {
        void ch.untrack();
        void client.removeChannel(ch);
      } catch {}
    },
  };
}
