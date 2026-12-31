import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BookOpen,
  CalendarHeart,
  Clock,
  Flag,
  Gamepad2,
  Languages,
  MessageCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserX,
  Wand2,
  X,
} from 'lucide-react';
import {
  CURATED_WOULD_YOU_RATHER,
  DATE_TIMES,
  DATE_VIBES,
  parseGameMessage,
} from '../lib/minigames';
import { analyzeConversationScamRisk } from '../lib/scamGuard';
import { getLocalTimeStatus } from '../lib/timezones';
import type {
  ChatMessageDoc,
  CulturalContextResult,
  DiscoveryProfile,
  GameCardPayload,
  MatchDoc,
  MiniGameType,
  PrivateAccountDoc,
  PublicProfileDoc,
  SafetyCheckInDoc,
} from '../types';
import { ACTIVE_CHAT_CAP_FREE, LIMITS } from '../types';
import { AvatarPortrait } from './AvatarPortrait';
import { FirstThreeDatesCard } from './FirstThreeDatesCard';

interface ChatViewProps {
  matches: MatchDoc[];
  activeMatchId: string | null;
  messages: ChatMessageDoc[];
  profiles: DiscoveryProfile[];
  currentUserPublic: PublicProfileDoc;
  privateAccount: PrivateAccountDoc;
  safetyCheckIn: SafetyCheckInDoc | null;
  loadingMessages: boolean;
  sending: boolean;
  onSelectMatch: (matchId: string | null) => void;
  onSendMessage: (match: MatchDoc, text: string) => Promise<void>;
  onSendGameMessage: (match: MatchDoc, payload: GameCardPayload) => Promise<void>;
  onTranslateMessage: (matchId: string, message: ChatMessageDoc, targetLang: string) => Promise<void>;
  onFetchIcebreakers: (match: MatchDoc) => Promise<string[]>;
  onFetchCulturalContext: (
    match: MatchDoc,
    message: ChatMessageDoc,
  ) => Promise<CulturalContextResult>;
  onFetchGamePrompt: (match: MatchDoc, gameType: MiniGameType) => Promise<GameCardPayload>;
  onOpenSafetyCheckIn: (match: MatchDoc) => void;
  onReportUser: (target: { userId: string; displayName: string }) => void;
  onUnmatch: (match: MatchDoc) => Promise<void>;
  onGoDiscover: () => void;
}

function getTimestampMs(raw: unknown): number {
  if (!raw) return 0;
  if (typeof raw === 'object' && raw !== null && 'toMillis' in raw) {
    const fn = (raw as { toMillis?: unknown }).toMillis;
    if (typeof fn === 'function') return fn.call(raw) as number;
  }
  if (typeof raw === 'string' || typeof raw === 'number') {
    const parsed = new Date(raw).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function ChatView({
  matches,
  activeMatchId,
  messages,
  profiles,
  currentUserPublic,
  privateAccount,
  safetyCheckIn,
  loadingMessages,
  sending,
  onSelectMatch,
  onSendMessage,
  onSendGameMessage,
  onTranslateMessage,
  onFetchIcebreakers,
  onFetchCulturalContext,
  onFetchGamePrompt,
  onOpenSafetyCheckIn,
  onReportUser,
  onUnmatch,
  onGoDiscover,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [showOriginalIds, setShowOriginalIds] = useState<Record<string, boolean>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [cultureLoadingId, setCultureLoadingId] = useState<string | null>(null);
  const [cultureNotes, setCultureNotes] = useState<Record<string, CulturalContextResult>>({});
  const [icebreakers, setIcebreakers] = useState<string[]>([]);
  const [loadingIcebreakers, setLoadingIcebreakers] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [confirmUnmatch, setConfirmUnmatch] = useState(false);
  const [unmatching, setUnmatching] = useState(false);

  // Active Chat Cap (Anti-Ghosting) state persisted per user
  const pausedStorageKey = `cupid_paused_matches_${currentUserPublic.userId}`;
  const [inboxTab, setInboxTab] = useState<'active' | 'paused'>('active');
  const [pausedIds, setPausedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(`cupid_paused_matches_${currentUserPublic.userId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [dismissedScamAlertFor, setDismissedScamAlertFor] = useState<Record<string, boolean>>({});
  const [datesDrawerOpen, setDatesDrawerOpen] = useState(false);

  // Mini-games drawer
  const [gamesOpen, setGamesOpen] = useState(false);
  const [gameTab, setGameTab] = useState<MiniGameType>('two_truths');
  const [truth1, setTruth1] = useState('');
  const [truth2, setTruth2] = useState('');
  const [lieItem, setLieItem] = useState('');
  const [wyrIdx, setWyrIdx] = useState(0);
  const [dateVibe, setDateVibe] = useState(DATE_VIBES[0]);
  const [dateTime, setDateTime] = useState(DATE_TIMES[0]);
  const [dateSpot, setDateSpot] = useState('');
  const [loadingGamePrompt, setLoadingGamePrompt] = useState(false);
  const [gameChoices, setGameChoices] = useState<Record<string, number | string>>({});

  const bottomRef = useRef<HTMLDivElement>(null);

  const togglePauseMatch = (matchId: string) => {
    setPausedIds((prev) => {
      const next = prev.includes(matchId)
        ? prev.filter((id) => id !== matchId)
        : [...prev, matchId];
      try {
        window.localStorage.setItem(pausedStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const hasUnlimitedChatSlots = privateAccount.goldTier !== 'free';
  const activeMatches = useMemo(
    () => matches.filter((m) => !pausedIds.includes(m.matchId)),
    [matches, pausedIds],
  );
  const pausedMatches = useMemo(
    () => matches.filter((m) => pausedIds.includes(m.matchId)),
    [matches, pausedIds],
  );
  const displayedMatches = inboxTab === 'active' ? activeMatches : pausedMatches;
  const isAtChatCap = !hasUnlimitedChatSlots && activeMatches.length >= ACTIVE_CHAT_CAP_FREE;

  const scamAlert = useMemo(() => analyzeConversationScamRisk(messages), [messages]);

  const activeMatch = matches.find((m) => m.matchId === activeMatchId) || null;
  const partnerProfile = activeMatch
    ? profiles.find((p) => p.id === activeMatch.partnerId)
    : undefined;

  const partnerTime = useMemo(() => {
    if (!activeMatch) return null;
    return getLocalTimeStatus(
      activeMatch.partnerCity,
      activeMatch.partnerCountry,
      partnerProfile?.timeZone,
      currentUserPublic.city,
      currentUserPublic.country,
      currentUserPublic.timeZone,
    );
  }, [activeMatch, partnerProfile?.timeZone, currentUserPublic.city, currentUserPublic.country, currentUserPublic.timeZone]);

  const isStaleMatch = useMemo(() => {
    if (!activeMatch) return false;
    const lastMs = getTimestampMs(activeMatch.lastMessageAt) || getTimestampMs(activeMatch.updatedAt);
    if (!lastMs) return false;
    return Date.now() - lastMs > 48 * 60 * 60 * 1000;
  }, [activeMatch]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeMatchId]);

  useEffect(() => {
    setIcebreakers([]);
    setCultureNotes({});
    setChatError(null);
    setConfirmUnmatch(false);
    setGamesOpen(false);
    setDatesDrawerOpen(false);
  }, [activeMatchId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMatch || !draft.trim() || sending) return;
    const text = draft.trim().slice(0, LIMITS.messageMax);
    setDraft('');
    setChatError(null);
    try {
      await onSendMessage(activeMatch, text);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not send message.');
    }
  };

  const handleTranslate = async (msg: ChatMessageDoc) => {
    if (!activeMatch || !msg.id) return;
    setTranslatingId(msg.id);
    setChatError(null);
    try {
      await onTranslateMessage(activeMatch.matchId, msg, privateAccount.preferredLanguage);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setTranslatingId(null);
    }
  };

  const handleCultureNote = async (msg: ChatMessageDoc) => {
    if (!activeMatch || !msg.id) return;
    if (cultureNotes[msg.id]) {
      setCultureNotes((prev) => {
        const next = { ...prev };
        delete next[msg.id!];
        return next;
      });
      return;
    }
    setCultureLoadingId(msg.id);
    setChatError(null);
    try {
      const note = await onFetchCulturalContext(activeMatch, msg);
      setCultureNotes((prev) => ({ ...prev, [msg.id!]: note }));
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Could not load cultural context note.',
      );
    } finally {
      setCultureLoadingId(null);
    }
  };

  const handleIcebreakers = async () => {
    if (!activeMatch || loadingIcebreakers) return;
    setLoadingIcebreakers(true);
    setChatError(null);
    try {
      const list = await onFetchIcebreakers(activeMatch);
      setIcebreakers(list);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not load icebreakers.');
    } finally {
      setLoadingIcebreakers(false);
    }
  };

  const handleUnmatchConfirm = async () => {
    if (!activeMatch || unmatching) return;
    setUnmatching(true);
    setChatError(null);
    try {
      await onUnmatch(activeMatch);
      setConfirmUnmatch(false);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not unmatch right now.');
    } finally {
      setUnmatching(false);
    }
  };

  const handleSendTwoTruths = async () => {
    if (!activeMatch) return;
    const t1 = truth1.trim().slice(0, 90);
    const t2 = truth2.trim().slice(0, 90);
    const lie = lieItem.trim().slice(0, 90);
    if (!t1 || !t2 || !lie) {
      setChatError('Fill in two truths and one lie to send the card.');
      return;
    }
    const lieIndex = Math.floor(Math.random() * 3);
    const items = [t1, t2];
    items.splice(lieIndex, 0, lie);
    setChatError(null);
    try {
      await onSendGameMessage(activeMatch, {
        type: 'two_truths',
        title: 'Two Truths & a Lie',
        items,
        lieIndex,
      });
      setTruth1('');
      setTruth2('');
      setLieItem('');
      setGamesOpen(false);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not send mini-game.');
    }
  };

  const handleSendWyr = async (custom?: GameCardPayload) => {
    if (!activeMatch) return;
    const fallback = CURATED_WOULD_YOU_RATHER[wyrIdx % CURATED_WOULD_YOU_RATHER.length];
    const payload: GameCardPayload = custom || {
      type: 'would_you_rather',
      title: 'Would You Rather',
      question: fallback.question,
      optionA: fallback.optionA,
      optionB: fallback.optionB,
    };
    setChatError(null);
    try {
      await onSendGameMessage(activeMatch, payload);
      setGamesOpen(false);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not send mini-game.');
    }
  };

  const handleSendFirstDate = async () => {
    if (!activeMatch) return;
    setChatError(null);
    try {
      await onSendGameMessage(activeMatch, {
        type: 'first_date',
        title: 'Plan Our First Date',
        dateVibe,
        dateTime,
        dateSpot: dateSpot.trim().slice(0, 70) || activeMatch.partnerCity,
        city: activeMatch.partnerCity,
      });
      setDateSpot('');
      setGamesOpen(false);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not send date plan.');
    }
  };

  const handleSparkGameIdea = async () => {
    if (!activeMatch || loadingGamePrompt) return;
    setLoadingGamePrompt(true);
    setChatError(null);
    try {
      const idea = await onFetchGamePrompt(activeMatch, gameTab);
      if (idea.type === 'two_truths' && idea.items && idea.items.length >= 3) {
        const lieIdx = typeof idea.lieIndex === 'number' ? idea.lieIndex : 2;
        const truths = idea.items.filter((_, i) => i !== lieIdx);
        setTruth1(truths[0] || idea.items[0]);
        setTruth2(truths[1] || idea.items[1]);
        setLieItem(idea.items[lieIdx] || idea.items[2]);
      } else if (idea.type === 'would_you_rather') {
        await handleSendWyr(idea);
      } else if (idea.type === 'first_date') {
        if (idea.dateVibe) setDateVibe(idea.dateVibe);
        if (idea.dateSpot) setDateSpot(idea.dateSpot);
      }
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Could not generate a custom prompt.',
      );
    } finally {
      setLoadingGamePrompt(false);
    }
  };

  if (matches.length === 0) {
    return (
      <div className="glass-panel rounded-3xl p-10 text-center space-y-4 max-w-md mx-auto my-8">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mx-auto text-rose-300">
          <MessageCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="font-display text-xl font-bold text-white">No matches yet</h2>
          <p className="text-sm text-[#a199b5]">
            Like someone on Discover or the Radar map to start a translated conversation.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoDiscover}
          className="rose-violet-gradient min-h-[44px] px-5 rounded-xl text-sm font-medium text-white"
        >
          Browse profiles
        </button>
      </div>
    );
  }

  const safetyActive = safetyCheckIn?.status === 'active';

  return (
    <div className="grid lg:grid-cols-12 gap-4 h-[calc(100vh-180px)] min-h-[520px] max-h-[760px]">
      {/* Match list */}
      <aside
        className={`lg:col-span-4 glass-panel rounded-3xl overflow-hidden flex flex-col ${
          activeMatch ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-white/10 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Matches ({matches.length})
              </h2>
              <p className="text-xs text-[#a199b5]">
                Translating into {privateAccount.preferredLanguage}
              </p>
            </div>
            <span
              className={`text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                isAtChatCap ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {hasUnlimitedChatSlots
                ? `${activeMatches.length} active · Unlimited`
                : `${activeMatches.length}/${ACTIVE_CHAT_CAP_FREE} focus slots`}
            </span>
          </div>

          {!hasUnlimitedChatSlots && (
            <div className="space-y-1">
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isAtChatCap ? 'bg-amber-400' : 'rose-violet-gradient'
                  }`}
                  style={{
                    width: `${Math.min(100, (activeMatches.length / ACTIVE_CHAT_CAP_FREE) * 100)}%`,
                  }}
                />
              </div>
              {isAtChatCap && (
                <p className="text-[10px] text-amber-200/90 leading-snug">
                  Focus cap reached — pause a quiet chat to keep replies lively.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-1 bg-white/5 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setInboxTab('active')}
              className={`min-h-[32px] rounded-lg text-xs font-medium transition-colors tabular-nums ${
                inboxTab === 'active'
                  ? 'bg-white/14 text-white'
                  : 'text-[#a199b5] hover:text-white'
              }`}
            >
              Active ({activeMatches.length})
            </button>
            <button
              type="button"
              onClick={() => setInboxTab('paused')}
              className={`min-h-[32px] rounded-lg text-xs font-medium transition-colors tabular-nums ${
                inboxTab === 'paused'
                  ? 'bg-white/14 text-white'
                  : 'text-[#a199b5] hover:text-white'
              }`}
            >
              Paused ({pausedMatches.length})
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-white/6">
          {displayedMatches.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#9e91b5]">
              {inboxTab === 'active'
                ? 'No active chats. Resume a paused chat or start a new conversation.'
                : 'No paused chats. Pause quiet threads to keep your inbox focused.'}
            </div>
          ) : (
            displayedMatches.map((match) => {
              const profile = profiles.find((p) => p.id === match.partnerId);
              const selected = match.matchId === activeMatch?.matchId;
              return (
                <button
                  key={match.matchId}
                  type="button"
                  onClick={() => onSelectMatch(match.matchId)}
                  className={`w-full p-3.5 flex items-center gap-3 text-left transition-colors min-h-[68px] ${
                    selected ? 'bg-rose-500/14' : 'hover:bg-white/5'
                  }`}
                >
                  <AvatarPortrait
                    src={match.partnerPhotoUrl || profile?.photoUrl}
                    alt={match.partnerName}
                    initials={profile?.initials || match.partnerName.slice(0, 2).toUpperCase()}
                    fallbackGradient={
                      profile?.fallbackGradient || 'linear-gradient(135deg, #4b1d3d, #241335)'
                    }
                    className="w-12 h-12 rounded-full shrink-0"
                    showMonogramSize="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium text-sm text-white truncate">
                        {match.partnerName}
                      </p>
                      <span className="text-[11px] text-[#766d8c] shrink-0">
                        {match.partnerLanguage}
                      </span>
                    </div>
                    <p className="text-xs text-[#a199b5] truncate mt-0.5">
                      {match.lastMessage || `Say hello in ${match.partnerCity}`}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Active chat window */}
      <section
        className={`lg:col-span-8 glass-panel rounded-3xl overflow-hidden flex flex-col ${
          !activeMatch ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {activeMatch ? (
          <>
            {/* Thread Header */}
            <div className="p-3.5 sm:p-4 border-b border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectMatch(null)}
                    aria-label="Back to matches"
                    className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a199b5] hover:bg-white/10 hover:text-white shrink-0"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <AvatarPortrait
                    src={activeMatch.partnerPhotoUrl || partnerProfile?.photoUrl}
                    alt={activeMatch.partnerName}
                    initials={
                      partnerProfile?.initials ||
                      activeMatch.partnerName.slice(0, 2).toUpperCase()
                    }
                    fallbackGradient={
                      partnerProfile?.fallbackGradient ||
                      'linear-gradient(135deg, #4b1d3d, #241335)'
                    }
                    className="w-10 h-10 rounded-full shrink-0"
                    showMonogramSize="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-display font-bold text-sm text-white truncate">
                        {activeMatch.partnerName}
                      </p>
                      {partnerProfile?.fastResponder && (
                        <span className="text-[10px] text-emerald-300 whitespace-nowrap shrink-0">
                          · Fast responder
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#a199b5] truncate tabular-nums">
                      {[
                        `${activeMatch.partnerCity}, ${activeMatch.partnerCountry}`,
                        partnerTime
                          ? `${partnerTime.localTime} (${partnerTime.offsetDiffLabel})`
                          : '',
                        partnerTime?.overlapWindow || '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenSafetyCheckIn(activeMatch)}
                    aria-label="Open date safety check-in"
                    className={`min-h-[38px] px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors border ${
                      safetyActive
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                        : 'bg-white/6 hover:bg-white/12 border-white/10 text-[#d8d1e6]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">
                      {safetyActive ? 'Check-in active' : 'Check-in'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleIcebreakers}
                    disabled={loadingIcebreakers}
                    className="min-h-[38px] px-2.5 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-medium text-violet-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
                  >
                    <Wand2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">
                      {loadingIcebreakers ? 'Thinking…' : 'Openers'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDatesDrawerOpen((prev) => !prev)}
                    aria-label="Show First 3 Dates compatibility"
                    title="First 3 Dates"
                    className={`min-h-[38px] px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors border ${
                      datesDrawerOpen
                        ? 'bg-fuchsia-500/20 border-fuchsia-400/40 text-fuchsia-100'
                        : 'bg-white/6 hover:bg-white/12 border-white/10 text-[#d8d1e6]'
                    }`}
                  >
                    <CalendarHeart className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Dates</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePauseMatch(activeMatch.matchId)}
                    aria-label={
                      pausedIds.includes(activeMatch.matchId)
                        ? 'Resume conversation'
                        : 'Pause conversation to free a focus slot'
                    }
                    title={
                      pausedIds.includes(activeMatch.matchId) ? 'Resume chat' : 'Pause chat'
                    }
                    className="min-h-[38px] min-w-[38px] rounded-xl bg-white/6 hover:bg-white/12 text-[#a199b5] hover:text-white flex items-center justify-center transition-colors"
                  >
                    {pausedIds.includes(activeMatch.matchId) ? (
                      <ArchiveRestore className="w-4 h-4 text-emerald-300" />
                    ) : (
                      <Archive className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onReportUser({
                        userId: activeMatch.partnerId,
                        displayName: activeMatch.partnerName,
                      })
                    }
                    aria-label={`Report ${activeMatch.partnerName}`}
                    title="Report user"
                    className="min-h-[38px] min-w-[38px] rounded-xl bg-white/6 hover:bg-amber-500/20 text-[#a199b5] hover:text-amber-200 flex items-center justify-center transition-colors"
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmUnmatch((prev) => !prev)}
                    aria-label={`Unmatch ${activeMatch.partnerName}`}
                    title="Unmatch"
                    className="min-h-[38px] min-w-[38px] rounded-xl bg-white/6 hover:bg-rose-500/20 text-[#a199b5] hover:text-rose-200 flex items-center justify-center transition-colors"
                  >
                    <UserX className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Inline Unmatch Confirmation */}
              {confirmUnmatch && (
                <div className="bg-rose-500/12 border border-rose-400/30 rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-rose-100">
                    Unmatch {activeMatch.partnerName}? This hides the thread from your list.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmUnmatch(false)}
                      className="min-h-[34px] px-3 rounded-lg bg-white/10 text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={unmatching}
                      onClick={handleUnmatchConfirm}
                      className="min-h-[34px] px-3 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-semibold disabled:opacity-60"
                    >
                      {unmatching ? 'Removing…' : 'Unmatch'}
                    </button>
                  </div>
                </div>
              )}

              {/* 48h Stale Match Nudge */}
              {!confirmUnmatch && isStaleMatch && (
                <div className="bg-amber-500/10 border border-amber-400/25 rounded-2xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-amber-100 inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    Quiet for over 48 hours — keep the spark alive or clear your inbox.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() =>
                        onSendMessage(
                          activeMatch,
                          `Hey ${activeMatch.partnerName}! How has your week been in ${activeMatch.partnerCity}?`,
                        )
                      }
                      className="min-h-[32px] px-2.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 text-amber-100 font-medium"
                    >
                      Send quick nudge
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePauseMatch(activeMatch.matchId)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-white/8 hover:bg-white/14 text-[#d8d1e6]"
                    >
                      Pause to free slot
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmUnmatch(true)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-white/8 hover:bg-white/14 text-[#d8d1e6]"
                    >
                      Unmatch
                    </button>
                  </div>
                </div>
              )}

              {/* First 3 Dates Compatibility Drawer */}
              {datesDrawerOpen && partnerProfile && (
                <div className="pt-1">
                  <FirstThreeDatesCard
                    profile={partnerProfile}
                    currentUserProfile={currentUserPublic}
                    title={`First 3 Dates with ${activeMatch.partnerName}`}
                    onSuggestDate={async (label) => {
                      await onSendGameMessage(activeMatch, {
                        type: 'first_date',
                        title: 'Plan Our First Date',
                        dateVibe: label,
                        dateTime: DATE_TIMES[0],
                        dateSpot: activeMatch.partnerCity,
                        city: activeMatch.partnerCity,
                      });
                      setDatesDrawerOpen(false);
                    }}
                  />
                </div>
              )}

              {/* Private Real-Time Scam Guard Banner */}
              {scamAlert.level !== 'none' && !dismissedScamAlertFor[activeMatch.matchId] && (
                <div
                  className={`rounded-2xl p-3.5 border text-xs space-y-2 ${
                    scamAlert.level === 'high'
                      ? 'bg-rose-500/14 border-rose-400/40 text-rose-100'
                      : 'bg-amber-500/12 border-amber-400/35 text-amber-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <ShieldAlert
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          scamAlert.level === 'high' ? 'text-rose-300' : 'text-amber-300'
                        }`}
                      />
                      <div className="space-y-0.5">
                        <p className="font-semibold text-white">{scamAlert.title}</p>
                        <p className="text-[11px] opacity-90 leading-relaxed">
                          {scamAlert.summary}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDismissedScamAlertFor((prev) => ({
                          ...prev,
                          [activeMatch.matchId]: true,
                        }))
                      }
                      aria-label="Dismiss Scam Guard alert"
                      className="text-white/60 hover:text-white p-1 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <ul className="list-disc pl-6 space-y-0.5 text-[11px] opacity-90">
                    {scamAlert.tips.map((tip) => (
                      <li key={tip}>{tip}</li>
                    ))}
                  </ul>
                  <div className="flex items-center gap-2 pl-6 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        onReportUser({
                          userId: activeMatch.partnerId,
                          displayName: activeMatch.partnerName,
                        })
                      }
                      className="min-h-[30px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold inline-flex items-center gap-1"
                    >
                      <Flag className="w-3 h-3" />
                      <span>Report {activeMatch.partnerName}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loadingMessages ? (
                <div className="space-y-3">
                  <div className="h-12 w-2/3 rounded-2xl bg-white/5 animate-pulse" />
                  <div className="h-12 w-1/2 rounded-2xl bg-white/5 animate-pulse ml-auto" />
                </div>
              ) : messages.length === 0 ? (
                <div className="text-center py-8 space-y-2">
                  <p className="text-sm text-[#f5f2fa] font-medium">
                    Start a conversation with {activeMatch.partnerName}
                  </p>
                  <p className="text-xs text-[#a199b5]">
                    Tap Openers for warm ideas, Play for a mini-game, or write in your own language.
                  </p>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isMe = msg.senderRole === 'me';
                  const gameCard = parseGameMessage(msg.originalText);
                  const msgKey = msg.id || `idx-${idx}`;

                  if (gameCard) {
                    const picked = gameChoices[msgKey];
                    return (
                      <div
                        key={msgKey}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl p-4 bg-gradient-to-br from-fuchsia-500/18 via-violet-500/14 to-[#160b21] border border-fuchsia-400/35 space-y-2.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-fuchsia-200">
                            {gameCard.type === 'first_date' ? (
                              <CalendarHeart className="w-3.5 h-3.5" />
                            ) : (
                              <Gamepad2 className="w-3.5 h-3.5" />
                            )}
                            <span>{gameCard.title}</span>
                          </div>

                          {gameCard.type === 'two_truths' && gameCard.items && (
                            <div className="space-y-1.5">
                              <p className="text-[11px] text-[#c7bad9]">
                                {isMe ? 'Your round — spot the lie:' : 'Tap which one you think is the lie:'}
                              </p>
                              {gameCard.items.map((item, i) => {
                                const isPicked = picked === i;
                                const isLie = gameCard.lieIndex === i;
                                return (
                                  <button
                                    key={`${msgKey}-${i}`}
                                    type="button"
                                    onClick={() =>
                                      setGameChoices((prev) => ({ ...prev, [msgKey]: i }))
                                    }
                                    className={`w-full text-left px-3 py-2 rounded-xl text-xs border transition-colors ${
                                      isPicked
                                        ? isLie
                                          ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-100'
                                          : 'bg-rose-500/20 border-rose-400/45 text-rose-100'
                                        : 'bg-white/6 hover:bg-white/10 border-white/10 text-[#f5f2fa]'
                                    }`}
                                  >
                                    {i + 1}. {item}
                                    {isPicked && (
                                      <span className="ml-2 font-semibold">
                                        {isLie ? '· You caught the lie!' : '· Nope, that one is true!'}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {gameCard.type === 'would_you_rather' && (
                            <div className="space-y-2">
                              {gameCard.question && (
                                <p className="text-xs font-medium text-white">
                                  {gameCard.question}
                                </p>
                              )}
                              <div className="grid sm:grid-cols-2 gap-2">
                                {[
                                  { key: 'A', label: gameCard.optionA },
                                  { key: 'B', label: gameCard.optionB },
                                ].map((opt) => {
                                  const active = picked === opt.key;
                                  return (
                                    <button
                                      key={opt.key}
                                      type="button"
                                      onClick={() => {
                                        setGameChoices((prev) => ({
                                          ...prev,
                                          [msgKey]: opt.key,
                                        }));
                                        if (!isMe && opt.label) {
                                          setDraft(`I'd pick: ${opt.label}`);
                                        }
                                      }}
                                      className={`text-left px-3 py-2.5 rounded-xl text-xs border transition-colors ${
                                        active
                                          ? 'rose-violet-gradient border-transparent text-white font-medium'
                                          : 'bg-white/6 hover:bg-white/12 border-white/10 text-[#e6e0f0]'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {gameCard.type === 'first_date' && (
                            <div className="space-y-1.5">
                              <p className="text-sm font-semibold text-white">
                                {gameCard.dateVibe}
                              </p>
                              <p className="text-xs text-[#d8d1e6]">
                                {gameCard.dateSpot || gameCard.city} · {gameCard.dateTime}
                              </p>
                              {!isMe && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraft(`Count me in for ${gameCard.dateVibe} (${gameCard.dateTime})!`)
                                  }
                                  className="mt-1 min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white"
                                >
                                  Sounds great — reply
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }

                  const hasTranslation = Boolean(msg.translatedText);
                  const showingOriginal = Boolean(msg.id && showOriginalIds[msg.id]);
                  const displayedText =
                    hasTranslation && !showingOriginal ? msg.translatedText : msg.originalText;
                  const canTranslate =
                    !isMe &&
                    Boolean(msg.id) &&
                    msg.originalLang.toLowerCase() !==
                      privateAccount.preferredLanguage.toLowerCase();
                  const cultureNote = msg.id ? cultureNotes[msg.id] : undefined;

                  return (
                    <div
                      key={msgKey}
                      className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          isMe
                            ? 'rose-violet-gradient text-white rounded-br-md'
                            : 'bg-white/8 border border-white/10 text-[#f5f2fa] rounded-bl-md'
                        }`}
                      >
                        <p>{displayedText}</p>
                      </div>

                      {!isMe && msg.id && scamAlert.flaggedMessageIds.includes(msg.id) && (
                        <p className="mt-1 px-1 text-[10px] font-medium text-amber-300 inline-flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3 shrink-0" />
                          <span>Scam Guard flagged this message — private alert</span>
                        </p>
                      )}

                      {!isMe && msg.id && (
                        <div className="flex flex-wrap items-center gap-3 mt-1 px-1">
                          {hasTranslation ? (
                            <button
                              type="button"
                              onClick={() =>
                                setShowOriginalIds((prev) => ({
                                  ...prev,
                                  [msg.id!]: !prev[msg.id!],
                                }))
                              }
                              className="text-[11px] text-[#a199b5] hover:text-white inline-flex items-center gap-1"
                            >
                              <Languages className="w-3 h-3 text-violet-300" />
                              <span>
                                {showingOriginal
                                  ? `Show ${msg.translatedLang}`
                                  : `Show original (${msg.originalLang})`}
                              </span>
                            </button>
                          ) : canTranslate ? (
                            <button
                              type="button"
                              disabled={translatingId === msg.id}
                              onClick={() => handleTranslate(msg)}
                              className="text-[11px] text-rose-300 hover:text-rose-200 inline-flex items-center gap-1 disabled:opacity-60"
                            >
                              <Languages className="w-3 h-3" />
                              <span>
                                {translatingId === msg.id
                                  ? 'Translating…'
                                  : `Translate to ${privateAccount.preferredLanguage}`}
                              </span>
                            </button>
                          ) : null}

                          <button
                            type="button"
                            disabled={cultureLoadingId === msg.id}
                            onClick={() => handleCultureNote(msg)}
                            className="text-[11px] text-violet-300 hover:text-violet-200 inline-flex items-center gap-1 disabled:opacity-60"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>
                              {cultureLoadingId === msg.id
                                ? 'Reading tone…'
                                : cultureNote
                                  ? 'Hide culture note'
                                  : 'Culture note'}
                            </span>
                          </button>
                        </div>
                      )}

                      {cultureNote && (
                        <div className="mt-1.5 max-w-[85%] rounded-2xl bg-[#180d28] border border-violet-400/30 p-3 text-xs space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-violet-200">
                            <span>Cultural context · {cultureNote.tone}</span>
                            <button
                              type="button"
                              onClick={() => setDraft(cultureNote.replyTip)}
                              className="text-fuchsia-300 hover:text-fuchsia-200 whitespace-nowrap"
                            >
                              Use reply tip
                            </button>
                          </div>
                          <p className="text-[#d8d1e6] leading-relaxed">
                            {cultureNote.nuance}
                          </p>
                          <p className="text-[#a199b5]">
                            Literal sense: {cultureNote.literalMeaning}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Mini-Games Drawer */}
            {gamesOpen && (
              <div className="border-t border-white/10 bg-[#120a1f]/95 p-3.5 sm:p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {(
                      [
                        { id: 'two_truths', label: 'Two Truths' },
                        { id: 'would_you_rather', label: 'Would You Rather' },
                        { id: 'first_date', label: 'First Date' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setGameTab(tab.id)}
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                          gameTab === tab.id
                            ? 'rose-violet-gradient text-white'
                            : 'bg-white/6 text-[#a199b5] hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={loadingGamePrompt}
                      onClick={handleSparkGameIdea}
                      className="min-h-[34px] px-2.5 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 text-[11px] font-medium text-violet-100 inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-60"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{loadingGamePrompt ? 'Drafting…' : 'Spark idea'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGamesOpen(false)}
                      aria-label="Close mini-games"
                      className="min-h-[34px] min-w-[34px] rounded-xl text-[#a199b5] hover:text-white hover:bg-white/10 flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {gameTab === 'two_truths' && (
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={truth1}
                      onChange={(e) => setTruth1(e.target.value)}
                      maxLength={90}
                      placeholder="Truth #1"
                      className="min-h-[40px] rounded-xl bg-white/6 border border-white/10 px-3 text-xs text-white focus:outline-none focus:border-fuchsia-400/70"
                    />
                    <input
                      type="text"
                      value={truth2}
                      onChange={(e) => setTruth2(e.target.value)}
                      maxLength={90}
                      placeholder="Truth #2"
                      className="min-h-[40px] rounded-xl bg-white/6 border border-white/10 px-3 text-xs text-white focus:outline-none focus:border-fuchsia-400/70"
                    />
                    <input
                      type="text"
                      value={lieItem}
                      onChange={(e) => setLieItem(e.target.value)}
                      maxLength={90}
                      placeholder="Your playful lie"
                      className="min-h-[40px] rounded-xl bg-white/6 border border-rose-400/30 px-3 text-xs text-white focus:outline-none focus:border-rose-400/70"
                    />
                    <button
                      type="button"
                      disabled={sending}
                      onClick={handleSendTwoTruths}
                      className="sm:col-span-3 rose-violet-gradient min-h-[40px] rounded-xl text-xs font-semibold text-white"
                    >
                      Send Two Truths &amp; a Lie
                    </button>
                  </div>
                )}

                {gameTab === 'would_you_rather' && (
                  <div className="space-y-2.5">
                    {(() => {
                      const prompt =
                        CURATED_WOULD_YOU_RATHER[wyrIdx % CURATED_WOULD_YOU_RATHER.length];
                      return (
                        <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-1.5">
                          <p className="text-xs font-medium text-white">{prompt.question}</p>
                          <p className="text-[11px] text-[#b5a7c8]">
                            A: {prompt.optionA} · B: {prompt.optionB}
                          </p>
                        </div>
                      );
                    })()}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setWyrIdx((prev) => prev + 1)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-white/8 hover:bg-white/14 text-xs text-white"
                      >
                        Next prompt
                      </button>
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => handleSendWyr()}
                        className="flex-1 rose-violet-gradient min-h-[40px] rounded-xl text-xs font-semibold text-white"
                      >
                        Send Would You Rather card
                      </button>
                    </div>
                  </div>
                )}

                {gameTab === 'first_date' && (
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select
                      value={dateVibe}
                      onChange={(e) => setDateVibe(e.target.value)}
                      className="min-h-[40px] rounded-xl bg-[#161022] border border-white/10 px-3 text-xs text-white"
                    >
                      {DATE_VIBES.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <select
                      value={dateTime}
                      onChange={(e) => setDateTime(e.target.value)}
                      className="min-h-[40px] rounded-xl bg-[#161022] border border-white/10 px-3 text-xs text-white"
                    >
                      {DATE_TIMES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={dateSpot}
                      onChange={(e) => setDateSpot(e.target.value)}
                      maxLength={70}
                      placeholder={`Spot in ${activeMatch.partnerCity} (optional)`}
                      className="sm:col-span-2 min-h-[40px] rounded-xl bg-white/6 border border-white/10 px-3 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={sending}
                      onClick={handleSendFirstDate}
                      className="sm:col-span-2 rose-violet-gradient min-h-[40px] rounded-xl text-xs font-semibold text-white"
                    >
                      Send first-date plan card
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Icebreakers row */}
            {icebreakers.length > 0 && (
              <div className="px-4 py-2 border-t border-white/8 flex gap-2 overflow-x-auto no-scrollbar">
                {icebreakers.map((line) => (
                  <button
                    key={line}
                    type="button"
                    onClick={() => setDraft(line)}
                    className="shrink-0 text-xs text-violet-100 bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/25 rounded-xl px-3 py-1.5 transition-colors max-w-[260px] truncate"
                  >
                    {line}
                  </button>
                ))}
              </div>
            )}

            {chatError && (
              <p className="mx-4 mb-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                {chatError}
              </p>
            )}

            {/* Composer */}
            <form
              onSubmit={handleSend}
              className="p-3 sm:p-4 border-t border-white/10 flex items-center gap-2"
            >
              <button
                type="button"
                onClick={() => setGamesOpen((prev) => !prev)}
                aria-label="Toggle mini-games"
                className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors border ${
                  gamesOpen
                    ? 'bg-fuchsia-500/25 border-fuchsia-400/45 text-white'
                    : 'bg-white/6 hover:bg-white/12 border-white/10 text-fuchsia-200'
                }`}
              >
                <Gamepad2 className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Play</span>
              </button>
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={LIMITS.messageMax}
                placeholder={`Write to ${activeMatch.partnerName}…`}
                className="flex-1 min-h-[44px] rounded-xl bg-white/6 border border-white/10 px-4 text-sm text-white focus:outline-none focus:border-rose-400/70"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="Send message"
                className="rose-violet-gradient min-h-[44px] min-w-[44px] px-4 rounded-xl text-white flex items-center justify-center hover:opacity-95 transition-opacity disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-sm text-[#a199b5] p-6">
            Select a match to open the conversation.
          </div>
        )}
      </section>
    </div>
  );
}
