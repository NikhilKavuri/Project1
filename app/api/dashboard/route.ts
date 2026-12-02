import { NextRequest, NextResponse } from 'next/server';
import { rateSpyCommentsWithGemini } from '@/lib/ai/rateComments';
import { buildFullDigest } from '@/lib/preview/live';
import { getOrCreateUserState, readAppState, writeAppState, type UserAccountState } from '@/lib/store/appState';
import { currentUser, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { normalizeHandle } from '@/lib/youtube/normalizeHandle';

const DASH_COOKIE = 'clipspill-dash-state';

type DashCookieShape = Partial<Pick<
  UserAccountState,
  'userId' | 'channelHandle' | 'competitorHandles' | 'city' | 'country' | 'frequencyHours' | 'preferredHourIst' | 'triggerOnNewUpload' | 'onboarded' | 'lastSyncedAt' | 'nextRunAt'
>>;

function readDashCookie(request: NextRequest, expectedUserId: string): DashCookieShape {
  try {
    const raw = request.cookies.get(DASH_COOKIE)?.value;
    if (!raw) return {};
    const parsed = JSON.parse(raw) as DashCookieShape;
    if (!parsed || typeof parsed !== 'object' || parsed.userId !== expectedUserId) return {};
    return parsed;
  } catch {
    return {};
  }
}

function mergeAccount(base: UserAccountState, cookieData: DashCookieShape): UserAccountState {
  return {
    ...base,
    ...cookieData,
    competitorHandles: Array.isArray(cookieData.competitorHandles) ? cookieData.competitorHandles : base.competitorHandles
  };
}

function jsonWithDashCookie(request: NextRequest, payload: unknown, account: UserAccountState) {
  const response = NextResponse.json(payload);
  const cookieData: DashCookieShape = {
    userId: account.userId,
    channelHandle: account.channelHandle,
    competitorHandles: account.competitorHandles.slice(0, 5),
    city: account.city,
    country: account.country,
    frequencyHours: account.frequencyHours,
    preferredHourIst: account.preferredHourIst,
    triggerOnNewUpload: account.triggerOnNewUpload,
    onboarded: account.onboarded,
    lastSyncedAt: account.lastSyncedAt,
    nextRunAt: account.nextRunAt
  };
  response.cookies.set(DASH_COOKIE, JSON.stringify(cookieData), {
    httpOnly: true,
    sameSite: 'lax',
    secure: (process.env.SITE_URL ?? request.url).startsWith('https:'),
    path: '/',
    maxAge: 30 * 86_400
  });
  return response;
}

async function resolveUserId(request: NextRequest): Promise<{ userId: string; email: string; access?: string }> {
  if (isSupabaseConfigured()) {
    const account = await currentUser(request).catch(() => null);
    if (account?.user?.id) {
      return { userId: account.user.id, email: account.user.email ?? 'creator@clipspill.local', access: account.access };
    }
  }
  const cookieUid = request.cookies.get('clipspill-uid')?.value;
  return { userId: cookieUid || 'demo-creator', email: 'creator@clipspill.local' };
}

export async function GET(request: NextRequest) {
  const { userId, email, access } = await resolveUserId(request);
  const baseState = getOrCreateUserState(userId, email);
  let merged = mergeAccount(baseState, readDashCookie(request, userId));

  if (access && isSupabaseConfigured()) {
    try {
      const [profRes, digRes] = await Promise.all([
        supabase('/rest/v1/creator_profiles?select=channel_handle,competitor_handles,cadence,delivery_time&limit=1', {}, access),
        supabase('/rest/v1/creator_digests?select=digest&order=saved_at.desc&limit=20', {}, access)
      ]);
      if (profRes.ok) {
        const rows = await profRes.json() as Array<{ channel_handle?: string; competitor_handles?: string[]; cadence?: string; delivery_time?: string }>;
        const prof = rows[0];
        if (prof && !merged.channelHandle && prof.channel_handle) {
          merged = {
            ...merged,
            channelHandle: prof.channel_handle,
            competitorHandles: Array.isArray(prof.competitor_handles) ? prof.competitor_handles : merged.competitorHandles,
            frequencyHours: prof.cadence === 'weekly' ? 168 : prof.cadence === 'every_3_days' ? 72 : 48,
            preferredHourIst: Number(prof.delivery_time?.slice(0, 2)) || merged.preferredHourIst,
            onboarded: true
          };
        }
      }
      if (digRes.ok && !merged.digests.length) {
        const digRows = await digRes.json() as Array<{ digest: UserAccountState['digests'][number] }>;
        if (Array.isArray(digRows) && digRows.length) {
          merged = { ...merged, digests: digRows.map(r => r.digest) };
        }
      }
    } catch {
      // Fallback to local/cookie state
    }
  }

  return Response.json({ account: merged });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return Response.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const { userId, email, access } = await resolveUserId(request);
  const userState = mergeAccount(getOrCreateUserState(userId, email), readDashCookie(request, userId));
  const state = readAppState();

  if (body.action === 'complete_onboarding') {
    const channelHandle = typeof body.channelHandle === 'string' ? body.channelHandle.trim() : '';
    const city = typeof body.city === 'string' ? body.city.trim().slice(0, 80) : '';
    const country = typeof body.country === 'string' ? body.country.trim().slice(0, 80) : '';
    if (!city || !country) {
      return Response.json({ error: 'Enter your city and country to continue.' }, { status: 400 });
    }
    const competitorHandles: string[] = Array.isArray(body.competitorHandles)
      ? body.competitorHandles
        .map((h: unknown) => normalizeHandle(String(h)))
        .filter((r: ReturnType<typeof normalizeHandle>): r is { kind: 'handle'; value: string } => r?.kind === 'handle')
        .map((r: { kind: 'handle'; value: string }) => r.value)
        .slice(0, 5)
      : [];

    state.users[userId] = {
      ...userState,
      channelHandle,
      competitorHandles,
      city,
      country,
      onboarded: true
    };
    writeAppState(state);
    if (access && isSupabaseConfigured()) {
      await supabase('/rest/v1/creator_profiles?on_conflict=user_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          user_id: userId,
          channel_handle: channelHandle,
          competitor_handles: competitorHandles,
          cadence: userState.frequencyHours === 168 ? 'weekly' : userState.frequencyHours === 72 ? 'every_3_days' : 'every_2_days',
          delivery_time: `${String(userState.preferredHourIst).padStart(2, '0')}:00:00`,
          updated_at: new Date().toISOString()
        })
      }, access).catch(() => null);
    }
    return jsonWithDashCookie(request, { account: state.users[userId] }, state.users[userId]);
  }

  if (body.action === 'save_schedule') {
    const frequencyHours = [48, 72, 168].includes(Number(body.frequencyHours)) ? Number(body.frequencyHours) : 48;
    const preferredHourIst = Math.min(23, Math.max(0, Number(body.preferredHourIst ?? 9)));
    const triggerOnNewUpload = Boolean(body.triggerOnNewUpload);
    const channelHandle = typeof body.channelHandle === 'string' ? body.channelHandle.trim() : userState.channelHandle;
    const competitorHandles: string[] = Array.isArray(body.competitorHandles)
      ? body.competitorHandles
        .map((h: unknown) => normalizeHandle(String(h)))
        .filter((r: ReturnType<typeof normalizeHandle>): r is { kind: 'handle'; value: string } => r?.kind === 'handle')
        .map((r: { kind: 'handle'; value: string }) => r.value)
        .slice(0, 5)
      : userState.competitorHandles;

    state.users[userId] = {
      ...userState,
      frequencyHours,
      preferredHourIst,
      triggerOnNewUpload,
      channelHandle,
      competitorHandles,
      nextRunAt: new Date(Date.now() + frequencyHours * 3_600_000).toISOString()
    };
    writeAppState(state);
    if (access && isSupabaseConfigured()) {
      await supabase('/rest/v1/creator_profiles?on_conflict=user_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          user_id: userId,
          channel_handle: channelHandle,
          competitor_handles: competitorHandles,
          cadence: frequencyHours === 168 ? 'weekly' : frequencyHours === 72 ? 'every_3_days' : 'every_2_days',
          delivery_time: `${String(preferredHourIst).padStart(2, '0')}:00:00`,
          updated_at: new Date().toISOString()
        })
      }, access).catch(() => null);
    }
    return jsonWithDashCookie(request, { account: state.users[userId] }, state.users[userId]);
  }

  if (body.action === 'delta_spy') {
    const expand = Boolean(body.expand);
    const peers = userState.competitorHandles.length ? userState.competitorHandles : [];
    const location = userState.city && userState.country ? `${userState.city}, ${userState.country}` : undefined;
    const { digest, discoveredPeers } = await buildFullDigest({
      reference: userState.channelHandle || '',
      topic: 'Competitor Spy',
      peers,
      userId,
      location,
      expand
    });
    const rawQuestions = digest.scripts.flatMap(script =>
      'receipts' in script
        ? script.receipts.map(receipt => ({
          id: receipt.id,
          topic: script.title,
          author: receipt.author,
          text: receipt.text,
          likes: receipt.likes,
          url: receipt.url
        }))
        : []
    );
    const hijackQuestions = await rateSpyCommentsWithGemini(rawQuestions);

    state.users[userId] = {
      ...userState,
      competitorHandles: discoveredPeers.length ? discoveredPeers : userState.competitorHandles,
      lastSyncedAt: new Date().toISOString(),
      digests: [digest, ...userState.digests].slice(0, 20),
      hijackQuestions
    };
    writeAppState(state);
    return jsonWithDashCookie(request, { hijackQuestions, digest, discoveredPeers, account: state.users[userId] }, state.users[userId]);
  }

  return Response.json({ error: 'Unknown action.' }, { status: 400 });
}
