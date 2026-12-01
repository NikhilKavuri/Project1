import { NextRequest, NextResponse } from 'next/server';
import { readAppState, writeAppState } from '@/lib/store/appState';
import { currentUser, isSameOrigin, isSupabaseConfigured } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }

  let userId = 'local-demo-user';
  if (isSupabaseConfigured()) {
    const account = await currentUser(request).catch(() => null);
    if (!account?.user?.id) {
      return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
    }
    userId = account.user.id;
  }

  const state = readAppState();
  if (state.users[userId]) {
    delete state.users[userId].instagramAccessToken;
    delete state.users[userId].instagramUsername;
    delete state.users[userId].instagramUserId;
    delete state.users[userId].instagramTokenExpiresAt;
    writeAppState(state);
  }

  const response = NextResponse.json({ disconnected: true });
  response.cookies.delete('clipspill-ig-session');
  return response;
}
