import { NextResponse } from 'next/server';
import { generateScriptsWithGemini } from '@/lib/ai/generateScripts';
import type { Receipt, TopShortDna } from '@/lib/preview/types';

export async function POST(request: Request) {
  let body: {
    id?: unknown;
    title?: unknown;
    receipts?: unknown;
    topShortDna?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim().slice(0, 100) : 'script-ai';
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 180) : '';
  if (!title) {
    return NextResponse.json({ error: 'title is required.' }, { status: 400 });
  }

  const rawReceipts = Array.isArray(body.receipts) ? body.receipts : [];
  const receipts: Receipt[] = rawReceipts
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    .slice(0, 8)
    .map((r, index) => ({
      id: typeof r.id === 'string' ? r.id : `r-${index}`,
      author: typeof r.author === 'string' ? r.author.slice(0, 80) : '@viewer',
      text: typeof r.text === 'string' ? r.text.slice(0, 500) : '',
      likes: typeof r.likes === 'number' ? r.likes : 0,
      url: typeof r.url === 'string' ? r.url : null
    }))
    .filter(r => r.text.length > 0);

  const topShortDna = body.topShortDna && typeof body.topShortDna === 'object'
    ? (body.topShortDna as TopShortDna)
    : undefined;

  const [generated] = await generateScriptsWithGemini(
    [{ id, title, receipts, topShortDna }],
    ''
  );

  return NextResponse.json({ script: generated });
}
