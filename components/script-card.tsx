'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDownToLine, ArrowUpRight, Check, ChevronDown, ChevronUp, Clipboard, Lock, MessageSquare, Pencil, Play, RefreshCw, Sparkles, ThumbsUp, TrendingUp } from 'lucide-react';
import { isLockedScript, type Angle, type Format, type Receipt, type Script, type ScriptItem } from '../lib/preview/types';
import { BlurFade } from './magicui/blur-fade';
import { MagicCard } from './magicui/magic-card';
import { NumberTicker } from './magicui/number-ticker';
import { cn } from '@/lib/utils';

const angles: Angle[] = ['Demo', 'Mistake', 'Price breakdown'];
const formats: Format[] = ['Shorts', 'Reels'];

function downloadSticker(receipt: Receipt) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;
  canvas.width = 1080;
  context.font = '36px system-ui';
  const chunks = receipt.text.match(/\S+\s*/gu) ?? [];
  const lines: string[] = [];
  let line = '';
  for (const chunk of chunks) {
    if (line && context.measureText(line + chunk).width > 930) {
      lines.push(line.trim());
      line = '';
    }
    line += chunk;
    if (lines.length >= 7) break;
  }
  if (line && lines.length < 7) lines.push(line.trim());
  canvas.height = 148 + 50 * lines.length;
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.roundRect(28, 24, 1024, canvas.height - 45, 36);
  context.fill();
  context.fillStyle = '#6c90b8';
  context.font = 'bold 28px system-ui';
  context.fillText(receipt.author.slice(0, 48), 65, 84, 950);
  context.fillStyle = '#181c24';
  context.font = '36px system-ui';
  lines.forEach((text, index) => context.fillText(text, 65, 140 + index * 50, 950));
  const link = document.createElement('a');
  link.download = 'clipspill-reply-sticker.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function ScriptCard({
  script: initialScript,
  onUnlockRequest,
  loggedIn = false,
  liked = false,
  onLike,
  onRefreshIdeas,
  externalBusy = false
}: {
  script: ScriptItem;
  onUnlockRequest?: () => void;
  loggedIn?: boolean;
  liked?: boolean;
  onLike?: () => void;
  onRefreshIdeas?: () => void;
  externalBusy?: boolean;
}) {
  const [liveScript, setLiveScript] = useState<Script | null>(isLockedScript(initialScript) ? null : initialScript);
  const [angle, setAngle] = useState<Angle>('Demo');
  const [format, setFormat] = useState<Format>('Shorts');
  const [fills, setFills] = useState<Record<string, string>>({});
  const [editedBeats, setEditedBeats] = useState<Record<string, string>>({});
  const [editingScript, setEditingScript] = useState(false);
  const [scriptBusy, setScriptBusy] = useState(false);
  const [activeChip, setActiveChip] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [evidenceExpanded, setEvidenceExpanded] = useState(false);
  const staleReply = 'Good question! I’m putting together a quick test on this. What setup are you using?';

  const [draftReply, setDraftReply] = useState(
    isLockedScript(initialScript) || initialScript.reply === staleReply ? '' : initialScript.reply
  );
  const [draftCaption, setDraftCaption] = useState(isLockedScript(initialScript) ? '' : initialScript.reelCaption);
  const [replyBusy, setReplyBusy] = useState(false);

  const script = liveScript ?? initialScript;
  const isBusy = scriptBusy || externalBusy;

  async function regenerateScript(target: Script) {
    if (scriptBusy) return;
    setScriptBusy(true);
    try {
      const response = await fetch('/api/script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: target.id,
          title: target.title,
          receipts: target.receipts,
          topShortDna: target.topShortDna
        })
      });
      if (!response.ok) return;
      const data = (await response.json()) as { script?: Script };
      if (data.script) {
        setLiveScript(data.script);
        setEditedBeats({});
        setFills({});
        if (data.script.reply && data.script.reply !== staleReply) {
          setDraftReply(data.script.reply);
        }
        if (data.script.reelCaption) {
          setDraftCaption(data.script.reelCaption);
        }
      }
    } finally {
      setScriptBusy(false);
    }
  }

  useEffect(() => {
    if (isLockedScript(initialScript)) return;
    const isStaleTemplate = !initialScript.exampleStory
      || initialScript.angles.Demo[1]?.text.includes('[Insert your exact setup & model]')
      || initialScript.angles.Demo[0]?.text.startsWith('Here’s the quickest way to test this:');
    if (isStaleTemplate) {
      void regenerateScript(initialScript);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialScript.id]);

  async function suggestReply() {
    if (isLockedScript(script) || replyBusy) return;
    const topComment = script.receipts[0];
    setReplyBusy(true);
    try {
      const response = await fetch('/api/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commentAuthor: topComment?.author ?? '',
          commentText: topComment?.text ?? script.title,
          topicTitle: script.title
        })
      });
      if (!response.ok) return;
      const data = (await response.json()) as { reply?: string };
      if (data.reply) setDraftReply(data.reply);
    } finally {
      setReplyBusy(false);
    }
  }

  if (isLockedScript(script)) {
    return (
      <BlurFade delay={0.05}>
        <MagicCard className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#eff1f4] px-2.5 py-1 text-[11px] font-medium text-[#6b7280]">
                <Lock size={11} /> Locked Script
              </div>
              <h3 className="mt-2 text-xl font-semibold tracking-tight text-[#181c24] sm:text-2xl">
                {script.title}
              </h3>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#181c24] px-3 py-1.5 text-xs font-medium text-white">
              <Sparkles size={13} className="text-[#e85334]" />
              <span><NumberTicker value={script.score} /> demand · {script.questions} questions</span>
            </div>
          </div>

          <div className="relative mt-5 overflow-hidden rounded-2xl border border-slate-900/[0.06] bg-[#eff1f4] p-5">
            <div className="select-none pointer-events-none blur-md space-y-3" aria-hidden="true">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#181c24]">0–3s Hook</p>
              <p className="text-sm text-[#4b5563]">Locked viewer-backed opening hook tailored to your Top-Short pacing and outlier ratio.</p>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#181c24]">3–28s Proof Cuts</p>
              <p className="text-sm text-[#4b5563]">Locked step-by-step vertical script with interactive setup placeholders and 28–35s loop CTA.</p>
            </div>
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/50 p-4 text-center backdrop-blur-[2px]">
              <p className="text-xs font-semibold text-[#181c24]">
                {script.questions} verified questions · {script.likes} likes
              </p>
              <button
                type="button"
                onClick={onUnlockRequest}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#181c24] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
              >
                <Lock size={13} /> Unlock Automatic Delivery
              </button>
            </div>
          </div>
        </MagicCard>
      </BlurFade>
    );
  }

  const beats = script.angles[angle].map((beat, index) => {
    const baseBeat = format === 'Reels' && index === 2 ? { ...beat, time: '29–38s', label: 'Reels CTA', text: script.reelCta } : beat;
    const editKey = `${angle}-${format}-${index}`;
    return editedBeats[editKey] !== undefined ? { ...baseBeat, text: editedBeats[editKey] } : baseBeat;
  });
  const bracketBlanks = [...new Set(beats.flatMap(beat => beat.text.match(/\[[^\]]+\]/g) ?? []))];
  const chips = [
    ...new Set([
      ...(script.swappableChips ?? []).filter(chip => beats.some(beat => beat.text.includes(chip))),
      ...bracketBlanks
    ])
  ];
  const fill = (text: string) =>
    chips.reduce((value, chip) => value.replaceAll(chip, fills[chip]?.trim() || chip), text);
  const words = beats.reduce((count, beat) => count + fill(beat.text).split(/\s+/).filter(Boolean).length, 0);
  const seconds = Math.round(words / 2.6);

  function renderHighlighted(text: string) {
    if (!chips.length) return text;
    const escaped = chips
      .slice()
      .sort((a, b) => b.length - a.length)
      .map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const regex = new RegExp(`(${escaped.join('|')})`, 'g');
    const parts = text.split(regex);
    return parts.map((part, idx) => {
      if (!chips.includes(part)) return part;
      const display = fills[part]?.trim() || part.replace(/^\[|\]$/g, '');
      return (
        <button
          key={`${part}-${idx}`}
          type="button"
          onClick={() => setActiveChip(prev => (prev === part ? null : part))}
          title="Click to customize this detail"
          className={cn(
            'mx-0.5 inline-flex items-center rounded-md border px-1.5 py-0.5 text-[13px] font-semibold transition',
            activeChip === part
              ? 'border-[#e85334] bg-[#e85334] text-white'
              : 'border-[#e85334]/30 bg-[#e85334]/10 text-[#c93b1e] hover:bg-[#e85334]/20'
          )}
        >
          {display}
        </button>
      );
    });
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(label);
    } catch {
      setFeedback('Clipboard unavailable.');
    }
  }

  return (
    <BlurFade delay={0.05}>
      <MagicCard className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-xl font-semibold tracking-tight text-[#181c24] sm:text-2xl">
              {script.title}
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#6b7280]">
              {script.topShortDna && (
                <span className="inline-flex max-w-full items-start gap-1.5 rounded-2xl bg-[#eff1f4] px-3 py-1.5 text-[#181c24] sm:items-center sm:rounded-full sm:py-1">
                  <TrendingUp size={12} className="mt-0.5 shrink-0 text-[#6c90b8] sm:mt-0" />
                  <span className="break-words">
                    Top-Short DNA: {script.topShortDna.title} ({script.topShortDna.views.toLocaleString()} views · {script.topShortDna.wpm} WPM)
                  </span>
                </span>
              )}
              {script.framework && (
                <span className="rounded-full bg-[#eff1f4] px-2.5 py-1 text-[#6b7280]">
                  {script.framework.hookType}
                </span>
              )}
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#181c24] px-3 py-1.5 text-xs font-medium text-white">
            <Sparkles size={13} className="text-[#e85334]" />
            <span><NumberTicker value={script.score} /> demand</span>
          </div>
        </div>

        {(script.coreQuestion || script.receipts[0]) && (
          <div className="mt-4 rounded-2xl border border-slate-900/[0.06] bg-[#f8f9fb] p-3.5 text-xs">
            {script.coreQuestion && (
              <p className="font-semibold text-[#141518]">
                <span className="text-[#e85334]">What you&apos;re answering:</span> {script.coreQuestion}
              </p>
            )}
            {script.receipts[0] && (
              <p className={cn('text-[#646975]', script.coreQuestion && 'mt-1')}>
                Question viewers are asking: &ldquo;{script.receipts[0].text}&rdquo;
              </p>
            )}
          </div>
        )}

        {isBusy ? (
          <div className="mt-3 space-y-2 rounded-2xl border border-[#0b2545]/10 bg-[#0b2545]/[0.03] p-4" aria-label="Generating story">
            <div className="h-3 w-28 animate-pulse rounded-full bg-slate-200" />
            <div className="h-3.5 w-full animate-pulse rounded-full bg-slate-200" />
            <div className="h-3.5 w-5/6 animate-pulse rounded-full bg-slate-100" />
          </div>
        ) : script.exampleStory && (
          <div className="mt-3 rounded-2xl border border-[#0b2545]/10 bg-[#0b2545]/[0.03] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#0b2545]">
                Example Story
              </span>
              <span className="text-[11px] font-medium text-[#646975]">
                How it sounds on camera
              </span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-[#141518]">
              {script.exampleStory}
            </p>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/[0.06] pb-3">
          <div className="inline-flex rounded-full bg-[#eff1f4] p-1" role="group" aria-label="Format">
            {formats.map(item => (
              <button
                key={item}
                type="button"
                aria-pressed={format === item}
                onClick={() => setFormat(item)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-medium transition-all',
                  format === item
                    ? 'bg-white text-[#181c24] shadow-sm'
                    : 'text-[#6b7280] hover:text-[#181c24]'
                )}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Script angle">
            {angles.map(item => (
              <button
                key={item}
                type="button"
                aria-pressed={angle === item}
                onClick={() => setAngle(item)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-all',
                  angle === item
                    ? 'border-[#181c24] bg-[#181c24] text-white'
                    : 'border-slate-900/10 bg-white text-[#6b7280] hover:border-slate-900/25 hover:text-[#181c24]'
                )}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={`${angle}-${format}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="mt-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#6b7280]">
                {words} words · ~{seconds}s
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingScript(prev => !prev)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition',
                    editingScript
                      ? 'border-[#181c24] bg-[#181c24] text-white'
                      : 'border-slate-900/10 bg-[#f8f9fb] text-[#181c24] hover:bg-[#eff1f4]'
                  )}
                >
                  <Pencil size={11} />
                  {editingScript ? 'Done editing' : 'Edit script'}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void regenerateScript(script)}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-900/10 bg-white px-2.5 py-1 text-[11px] font-medium text-[#181c24] transition hover:bg-[#eff1f4] disabled:opacity-60"
                >
                  <Sparkles size={11} className="text-[#e85334]" />
                  {isBusy ? 'Generating…' : 'Rewrite with AI'}
                </button>
              </div>
            </div>
            {isBusy ? (
              <div className="divide-y divide-slate-900/[0.06]" aria-label="Generating AI script">
                {[1, 2, 3].map(row => (
                  <div key={row} className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-[72px_minmax(0,1fr)] sm:gap-4">
                    <div className="h-3.5 w-12 animate-pulse rounded-full bg-slate-100" />
                    <div className="space-y-2">
                      <div className="h-3 w-24 animate-pulse rounded-full bg-slate-200" />
                      <div className="h-3.5 w-full animate-pulse rounded-full bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="divide-y divide-slate-900/[0.06]">
                {beats.map((beat, index) => {
                  const editKey = `${angle}-${format}-${index}`;
                  return (
                    <div key={beat.time} className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-[72px_minmax(0,1fr)] sm:gap-4">
                      <span className="font-mono text-xs font-medium text-[#6c90b8]">{beat.time}</span>
                      <div>
                        <strong className="text-xs font-semibold uppercase tracking-wider text-[#181c24]">{beat.label}</strong>
                        {editingScript ? (
                          <textarea
                            rows={3}
                            value={fill(beat.text)}
                            onChange={event => setEditedBeats(prev => ({ ...prev, [editKey]: event.target.value }))}
                            aria-label={`Edit ${beat.label}`}
                            className="mt-1.5 w-full resize-y rounded-xl border border-slate-900/15 bg-[#f8f9fb] px-3 py-2 text-base leading-relaxed text-[#141518] focus:border-[#e85334] focus:bg-white focus:outline-none sm:text-sm"
                          />
                        ) : (
                          <p className="mt-1 text-sm leading-relaxed text-[#4b5563]">{renderHighlighted(beat.text)}</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {chips.length > 0 && (
          <div className="mt-2 border-t border-slate-900/[0.06] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#181c24]">
                Swappable details ({chips.length})
              </span>
              <span className="text-[11px] text-[#6b7280]">Tap any highlighted chip to swap</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {chips.map(chip => {
                const label = chip.replace(/^\[|\]$/g, '');
                const custom = fills[chip]?.trim();
                const isSelected = activeChip === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setActiveChip(prev => (prev === chip ? null : chip))}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition',
                      isSelected
                        ? 'border-[#e85334] bg-[#e85334] text-white'
                        : custom
                          ? 'border-[#0b2545]/20 bg-[#0b2545]/5 text-[#0b2545]'
                          : 'border-[#e85334]/25 bg-[#e85334]/10 text-[#c93b1e] hover:bg-[#e85334]/15'
                    )}
                  >
                    {custom || label}
                  </button>
                );
              })}
            </div>
            {activeChip && chips.includes(activeChip) && (
              <div className="mt-2.5 flex items-center gap-2">
                <input
                  autoFocus
                  value={fills[activeChip] ?? ''}
                  maxLength={80}
                  placeholder={`Replace "${activeChip.replace(/^\[|\]$/g, '')}"…`}
                  onChange={event => setFills({ ...fills, [activeChip]: event.target.value })}
                  className="flex-1 rounded-xl border border-[#e85334]/35 bg-[#f8f9fb] px-3 py-2 text-base text-[#181c24] placeholder:text-slate-400 focus:border-[#e85334] focus:bg-white focus:outline-none sm:text-xs"
                />
                {fills[activeChip] && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...fills };
                      delete next[activeChip];
                      setFills(next);
                    }}
                    className="rounded-xl border border-slate-900/10 bg-white px-2.5 py-2 text-xs font-medium text-[#6b7280] hover:text-[#181c24]"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="mt-3 border-t border-slate-900/[0.06] pt-3">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#181c24]">
            <span className="inline-flex items-center gap-1.5">
              <MessageSquare size={13} className="text-[#6c90b8]" />
              Asked Questions ({script.questions}) · Would you like to answer?
            </span>
            {script.receipts.length > 1 && (
              <button
                type="button"
                aria-expanded={evidenceExpanded}
                onClick={() => setEvidenceExpanded(prev => !prev)}
                className="inline-flex items-center gap-1 rounded-full border border-slate-900/10 bg-[#f8f9fb] px-2.5 py-1 text-[11px] font-medium text-[#181c24] transition hover:bg-[#eff1f4]"
              >
                {evidenceExpanded ? (
                  <>
                    Show less <ChevronUp size={12} />
                  </>
                ) : (
                  <>
                    +{script.receipts.length - 1} more <ChevronDown size={12} />
                  </>
                )}
              </button>
            )}
          </div>
          <ul className="mt-3 space-y-2">
            {(evidenceExpanded ? script.receipts : script.receipts.slice(0, 1)).map(receipt => (
              <li key={receipt.id} className="rounded-2xl bg-[#eff1f4] p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#181c24]">{receipt.author}</span>
                  <span className="text-[#6b7280]">{receipt.likes} likes</span>
                </div>
                <p className="mt-1 text-[#4b5563]">{receipt.text}</p>
                {receipt.url && (
                  <a
                    href={receipt.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 font-medium text-[#6c90b8] hover:underline"
                  >
                    Open comment <ArrowUpRight size={12} />
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>

        <details
          className="mt-3 border-t border-slate-900/[0.06] pt-3"
          onToggle={event => {
            if (event.currentTarget.open && (!draftReply.trim() || draftReply === staleReply)) {
              void suggestReply();
            }
          }}
        >
          <summary className="cursor-pointer text-xs font-semibold text-[#181c24]">
            Quick reply &amp; caption
          </summary>
          <div className="mt-2.5 space-y-2.5 rounded-2xl bg-[#eff1f4] p-3 text-xs text-[#4b5563]">
            <p className="text-[11px] font-medium text-[#6b7280]">
              {format === 'Reels'
                ? 'Editable Reels caption — tweak and copy to paste on Instagram:'
                : 'Editable draft reply — tweak, copy, and paste directly on YouTube:'}
            </p>
            {format !== 'Reels' && replyBusy ? (
              <div
                aria-label="Drafting reply"
                className="space-y-2 rounded-xl border border-slate-900/10 bg-white px-3 py-3"
              >
                <div className="h-3 w-11/12 animate-pulse rounded-full bg-slate-200" />
                <div className="h-3 w-4/5 animate-pulse rounded-full bg-slate-200" />
                <div className="h-3 w-2/5 animate-pulse rounded-full bg-slate-100" />
              </div>
            ) : (
              <textarea
                rows={3}
                value={format === 'Reels' ? draftCaption : draftReply}
                onChange={event =>
                  format === 'Reels'
                    ? setDraftCaption(event.target.value)
                    : setDraftReply(event.target.value)
                }
                aria-label={format === 'Reels' ? 'Editable Reels caption' : 'Editable quick reply'}
                className="w-full resize-y rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-base leading-relaxed text-[#181c24] focus:border-[#6c90b8] focus:outline-none sm:text-xs"
              />
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  copy(
                    format === 'Reels' ? fill(draftCaption) : fill(draftReply),
                    format === 'Reels' ? 'Caption copied' : 'Reply copied'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#181c24] shadow-sm transition hover:bg-slate-50"
              >
                <Clipboard size={12} /> Copy {format === 'Reels' ? 'caption' : 'reply'}
              </button>
              {format !== 'Reels' && (
                <button
                  type="button"
                  disabled={replyBusy}
                  onClick={() => void suggestReply()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/10 bg-white px-3 py-1.5 text-xs font-medium text-[#181c24] transition hover:bg-slate-50 disabled:opacity-60"
                >
                  <Sparkles size={12} className="text-[#e85334]" />
                  {replyBusy ? 'Drafting…' : 'Draft smart reply'}
                </button>
              )}
              {format !== 'Reels' && script.receipts[0]?.url && (
                <a
                  href={script.receipts[0].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-slate-900/10 bg-white px-3 py-1.5 text-xs font-medium text-[#6c90b8] transition hover:bg-slate-50"
                >
                  Open comment on YouTube <ArrowUpRight size={12} />
                </a>
              )}
            </div>
          </div>
        </details>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => copy(beats.map(beat => `${beat.time} ${beat.label}\n${fill(beat.text)}`).join('\n\n'), 'Script copied')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#181c24] px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
          >
            <Play size={13} /> Copy script
          </button>
          {script.receipts[0] && (
            <button
              type="button"
              onClick={() => downloadSticker(script.receipts[0])}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/10 bg-white px-4 py-2 text-xs font-medium text-[#181c24] transition hover:bg-[#eff1f4]"
            >
              <ArrowDownToLine size={13} /> Download Sticker PNG
            </button>
          )}
          {loggedIn && onLike && (
            <button
              type="button"
              onClick={onLike}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition',
                liked
                  ? 'border-emerald-600/25 bg-emerald-500/10 text-emerald-700'
                  : 'border-slate-900/10 bg-white text-[#181c24] hover:bg-[#eff1f4]'
              )}
            >
              <ThumbsUp size={13} /> {liked ? 'Liked' : 'Like idea'}
            </button>
          )}
          {loggedIn && onRefreshIdeas && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onRefreshIdeas}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#e85334]/25 bg-[#fff8f6] px-3.5 py-2 text-xs font-medium text-[#e85334] transition hover:bg-[#e85334] hover:text-white disabled:opacity-60"
            >
              <RefreshCw size={13} className={cn(externalBusy && 'animate-spin')} />
              {externalBusy ? 'Finding new ideas…' : 'Try different creators'}
            </button>
          )}
          {feedback && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6c90b8]" role="status">
              <Check size={13} /> {feedback}
            </span>
          )}
        </div>
      </MagicCard>
    </BlurFade>
  );
}
