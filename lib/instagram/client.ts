import type { Comment } from '../comments/zeroHallucinationCluster';
import type { Creator, Upload } from '../youtube/client';
import type { TopShortDna } from '../preview/types';
import { ScanError } from '../preview/scanError';

export type InstagramChannelData = {
  creator: Creator;
  uploads: Upload[];
  comments: Comment[];
  topShortDna: TopShortDna[];
};

const IG_API_BASE = 'https://api.instagram.com';
const IG_GRAPH_BASE = 'https://graph.instagram.com';
const FB_GRAPH_BASE = 'https://graph.facebook.com/v21.0';

function getFbConfigId(): string {
  return (process.env.INSTAGRAM_LOGIN_CONFIG_ID ?? process.env.FACEBOOK_LOGIN_CONFIG_ID ?? '').trim();
}

export function isInstagramConfigured(): boolean {
  return Boolean(process.env.INSTAGRAM_APP_ID?.trim() && process.env.INSTAGRAM_APP_SECRET?.trim());
}

export function getInstagramRedirectUri(origin: string): string {
  return process.env.INSTAGRAM_REDIRECT_URI?.trim() || `${origin.replace(/\/$/, '')}/api/instagram/callback`;
}

export function getInstagramAuthUrl(origin: string, state: string): string {
  const clientId = process.env.INSTAGRAM_APP_ID?.trim() ?? '';
  const redirectUri = getInstagramRedirectUri(origin);
  const configId = getFbConfigId();

  if (configId) {
    const params = new URLSearchParams({
      client_id: clientId,
      config_id: configId,
      display: 'popup',
      override_default_response_type: 'true',
      redirect_uri: redirectUri,
      response_type: 'code',
      state,
      prompt: 'login'
    });
    return `https://www.facebook.com/dialog/oauth?${params.toString()}`;
  }

  const params = new URLSearchParams({
    enable_fb_login: '0',
    force_authentication: '1',
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'instagram_business_basic,instagram_business_manage_comments',
    state
  });
  return `${IG_API_BASE}/oauth/authorize?${params.toString()}`;
}

export async function exchangeInstagramCode(code: string, origin: string): Promise<{
  accessToken: string;
  expiresAt: string;
  userId: string;
  username: string;
  authMode: 'instagram' | 'facebook';
}> {
  const clientId = process.env.INSTAGRAM_APP_ID?.trim() ?? '';
  const clientSecret = process.env.INSTAGRAM_APP_SECRET?.trim() ?? '';
  const redirectUri = getInstagramRedirectUri(origin);
  const configId = getFbConfigId();

  if (configId) {
    const tokenParams = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      client_secret: clientSecret,
      code
    });
    const tokenRes = await fetch(`${FB_GRAPH_BASE}/oauth/access_token?${tokenParams.toString()}`);
    const tokenData = await tokenRes.json().catch(() => null) as {
      access_token?: string;
      expires_in?: number;
      error?: { message?: string };
    } | null;
    if (!tokenRes.ok || !tokenData?.access_token) {
      throw new Error(tokenData?.error?.message || 'Could not exchange Facebook/Instagram authorization code.');
    }

    const accessToken = tokenData.access_token;
    const expiresIn = typeof tokenData.expires_in === 'number' ? tokenData.expires_in : 60 * 86_400;

    const pagesParams = new URLSearchParams({
      fields: 'id,name,instagram_business_account{id,username}',
      access_token: accessToken
    });
    const pagesRes = await fetch(`${FB_GRAPH_BASE}/me/accounts?${pagesParams.toString()}`);
    const pagesData = await pagesRes.json().catch(() => null) as {
      data?: Array<{
        id: string;
        name?: string;
        instagram_business_account?: { id?: string; username?: string };
      }>;
    } | null;

    const igAccount = pagesData?.data?.find(p => p.instagram_business_account?.id)?.instagram_business_account;
    if (!igAccount?.id || !igAccount?.username) {
      throw new Error('No Instagram Business or Creator account linked to your Facebook Page was found.');
    }

    return {
      accessToken,
      expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
      userId: igAccount.id,
      username: igAccount.username,
      authMode: 'facebook'
    };
  }

  const form = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
    code
  });

  const shortRes = await fetch(`${IG_API_BASE}/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString()
  });
  const shortData = await shortRes.json().catch(() => null) as { access_token?: string; user_id?: string | number; error_message?: string } | null;
  if (!shortRes.ok || !shortData?.access_token) {
    throw new Error(shortData?.error_message || 'Could not exchange Instagram authorization code.');
  }

  let accessToken = shortData.access_token;
  let expiresIn = 3600;

  const longParams = new URLSearchParams({
    grant_type: 'ig_exchange_token',
    client_secret: clientSecret,
    access_token: accessToken
  });
  const longRes = await fetch(`${IG_GRAPH_BASE}/access_token?${longParams.toString()}`);
  const longData = await longRes.json().catch(() => null) as { access_token?: string; expires_in?: number } | null;
  if (longRes.ok && longData?.access_token) {
    accessToken = longData.access_token;
    expiresIn = typeof longData.expires_in === 'number' ? longData.expires_in : 60 * 86_400;
  }

  const meParams = new URLSearchParams({
    fields: 'user_id,username',
    access_token: accessToken
  });
  const meRes = await fetch(`${IG_GRAPH_BASE}/me?${meParams.toString()}`);
  const meData = await meRes.json().catch(() => null) as { user_id?: string; id?: string; username?: string } | null;
  if (!meRes.ok || !meData?.username) {
    throw new Error('Connected Instagram token, but could not load profile username.');
  }

  return {
    accessToken,
    expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
    userId: String(meData.user_id ?? meData.id ?? shortData.user_id ?? ''),
    username: meData.username,
    authMode: 'instagram'
  };
}

export function extractInstagramShortcode(input: string): string | null {
  const trimmed = input.trim();
  if (!/instagram\.com/i.test(trimmed)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (!/(^|\.)instagram\.com$/i.test(url.hostname)) return null;
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && ['reel', 'reels', 'p', 'tv'].includes(parts[0].toLowerCase())) {
      return parts[1];
    }
    return null;
  } catch {
    return null;
  }
}

type IgMediaItem = {
  id: string;
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  permalink?: string;
  timestamp?: string;
  like_count?: number;
  comments_count?: number;
};

type IgCommentItem = {
  id: string;
  text?: string;
  username?: string;
  like_count?: number;
  timestamp?: string;
  replies?: { data?: Array<{ username?: string }> };
};

export async function fetchInstagramReelChannelData({
  accessToken,
  username,
  userId,
  authMode = 'instagram',
  reelUrl
}: {
  accessToken: string;
  username: string;
  userId?: string;
  authMode?: 'instagram' | 'facebook';
  reelUrl?: string;
}): Promise<InstagramChannelData> {
  const graphBase = authMode === 'facebook' ? FB_GRAPH_BASE : IG_GRAPH_BASE;
  const mediaOwner = authMode === 'facebook' && userId ? encodeURIComponent(userId) : 'me';
  const mediaParams = new URLSearchParams({
    fields: 'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count',
    limit: '20',
    access_token: accessToken
  });
  const mediaRes = await fetch(`${graphBase}/${mediaOwner}/media?${mediaParams.toString()}`, {
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store'
  });
  const mediaJson = await mediaRes.json().catch(() => null) as { data?: IgMediaItem[]; error?: { message?: string } } | null;
  if (!mediaRes.ok || !Array.isArray(mediaJson?.data)) {
    throw new ScanError(mediaJson?.error?.message || 'Could not read Reels from your Instagram account. Reconnect Instagram in Dashboard.', 502);
  }

  const reels = mediaJson.data.filter(item => item.media_product_type === 'REELS' || item.media_type === 'VIDEO');
  if (!reels.length) {
    throw new ScanError('No Reels found on your connected Instagram account yet.', 404);
  }

  const shortcode = reelUrl ? extractInstagramShortcode(reelUrl) : null;
  const selected = shortcode
    ? reels.find(r => r.permalink?.includes(`/${shortcode}`)) ?? null
    : reels[0];

  if (!selected) {
    throw new ScanError('Could not find that Reel on your connected Instagram account. Make sure the link belongs to your connected account.', 404);
  }

  const commentsParams = new URLSearchParams({
    fields: 'id,text,username,like_count,timestamp,replies{username}',
    limit: '50',
    access_token: accessToken
  });
  const commentsRes = await fetch(`${graphBase}/${encodeURIComponent(selected.id)}/comments?${commentsParams.toString()}`, {
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store'
  });
  const commentsJson = await commentsRes.json().catch(() => null) as { data?: IgCommentItem[]; error?: { message?: string } } | null;
  if (!commentsRes.ok || !Array.isArray(commentsJson?.data)) {
    throw new ScanError(commentsJson?.error?.message || 'Could not read comments from that Instagram Reel.', 502);
  }

  const ownerLower = username.toLowerCase().replace(/^@/, '');
  const comments: Comment[] = commentsJson.data
    .filter(c => typeof c.text === 'string' && c.text.trim().length > 0)
    .map(c => {
      const author = (c.username || 'viewer').replace(/^@/, '');
      const ownerReplied = Boolean(
        c.replies?.data?.some(r => (r.username || '').toLowerCase().replace(/^@/, '') === ownerLower)
      );
      return {
        id: c.id,
        videoId: selected.id,
        authorHandle: `@${author}`,
        rawText: c.text!.trim(),
        likeCount: typeof c.like_count === 'number' ? c.like_count : 0,
        replyCount: Array.isArray(c.replies?.data) ? c.replies.data.length : 0,
        publishedAt: c.timestamp || new Date().toISOString(),
        ownerReplied
      };
    });

  return {
    creator: {
      id: selected.id,
      title: `@${ownerLower} (Instagram)`,
      handle: `@${ownerLower}`,
      avatarUrl: null,
      uploadsPlaylistId: null,
      subscriberCount: null
    },
    uploads: reels.slice(0, 5).map(r => ({
      id: r.id,
      title: (r.caption || 'Instagram Reel').split('\n')[0].slice(0, 100),
      description: r.caption || '',
      publishedAt: r.timestamp || new Date().toISOString()
    })),
    comments,
    topShortDna: [{
      title: (selected.caption || 'Latest Instagram Reel').split('\n')[0].slice(0, 80),
      views: typeof selected.like_count === 'number' ? selected.like_count * 12 : 1000,
      outlierRatio: 1.8,
      wpm: 158,
      hookSeconds: 3
    }]
  };
}
