import { NextRequest, NextResponse } from 'next/server';
import { exchangeInstagramCode } from '@/lib/instagram/client';
import { getOrCreateUserState, readAppState, writeAppState } from '@/lib/store/appState';
import { currentUser, isSupabaseConfigured } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin || process.env.SITE_URL || 'http://localhost:3000';
  const code = request.nextUrl.searchParams.get('code') ?? '';
  const state = request.nextUrl.searchParams.get('state') ?? '';
  const savedState = request.cookies.get('clipspill-ig-state')?.value ?? '';

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(new URL('/dashboard?instagram=error', origin));
  }

  let userId = 'local-demo-user';
  if (isSupabaseConfigured()) {
    const account = await currentUser(request).catch(() => null);
    if (!account?.user?.id) {
      return NextResponse.redirect(new URL('/login', origin));
    }
    userId = account.user.id;
  }

  try {
    const token = await exchangeInstagramCode(code, origin);
    getOrCreateUserState(userId);
    const appState = readAppState();
    appState.users[userId] = {
      ...appState.users[userId],
      instagramAccessToken: token.accessToken,
      instagramUsername: token.username,
      instagramUserId: token.userId,
      instagramAuthMode: token.authMode,
      instagramTokenExpiresAt: token.expiresAt,
      instagramUrl: `https://instagram.com/${token.username}`
    };
    writeAppState(appState);

    const response = NextResponse.redirect(new URL('/dashboard?instagram=connected', origin));
    response.cookies.delete('clipspill-ig-state');
    response.cookies.set('clipspill-ig-session', JSON.stringify({
      accessToken: token.accessToken,
      username: token.username,
      userId: token.userId,
      authMode: token.authMode,
      expiresAt: token.expiresAt
    }), {
      httpOnly: true,
      sameSite: 'lax',
      secure: origin.startsWith('https:'),
      path: '/',
      maxAge: 60 * 86_400
    });
    return response;
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Could not complete Instagram sign-in.';
    return NextResponse.redirect(new URL(`/dashboard?instagram=error&reason=${encodeURIComponent(reason)}`, origin));
  }
}
