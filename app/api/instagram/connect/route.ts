import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getInstagramAuthUrl, isInstagramConfigured } from '@/lib/instagram/client';
import { currentUser, isSupabaseConfigured } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin || process.env.SITE_URL || 'http://localhost:3000';
  if (isSupabaseConfigured()) {
    const account = await currentUser(request).catch(() => null);
    if (!account?.user) {
      return NextResponse.redirect(new URL('/login', origin));
    }
  }

  if (!isInstagramConfigured()) {
    return NextResponse.redirect(new URL('/dashboard?instagram=not_configured', origin));
  }

  const state = randomUUID();
  const response = NextResponse.redirect(getInstagramAuthUrl(origin, state));
  response.cookies.set('clipspill-ig-state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: origin.startsWith('https:'),
    path: '/',
    maxAge: 600
  });
  return response;
}
