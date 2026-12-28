import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Languages,
  MessageCircle,
  Send,
  Wand2,
} from 'lucide-react';
import type {
  ChatMessageDoc,
  DiscoveryProfile,
  MatchDoc,
  PrivateAccountDoc,
} from '../types';
import { LIMITS } from '../types';
import { AvatarPortrait } from './AvatarPortrait';

interface ChatViewProps {
  matches: MatchDoc[];
  activeMatchId: string | null;
  messages: ChatMessageDoc[];
  profiles: DiscoveryProfile[];
  privateAccount: PrivateAccountDoc;
  loadingMessages: boolean;
  sending: boolean;
  onSelectMatch: (matchId: string | null) => void;
  onSendMessage: (match: MatchDoc, text: string) => Promise<void>;
  onTranslateMessage: (matchId: string, message: ChatMessageDoc, targetLang: string) => Promise<void>;
  onFetchIcebreakers: (match: MatchDoc) => Promise<string[]>;
  onGoDiscover: () => void;
}

export function ChatView({
  matches,
  activeMatchId,
  messages,
  profiles,
  privateAccount,
  loadingMessages,
  sending,
  onSelectMatch,
  onSendMessage,
  onTranslateMessage,
  onFetchIcebreakers,
  onGoDiscover,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [showOriginalIds, setShowOriginalIds] = useState<Record<string, boolean>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [icebreakers, setIcebreakers] = useState<string[]>([]);
  const [loadingIcebreakers, setLoadingIcebreakers] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const activeMatch = matches.find((m) => m.matchId === activeMatchId) || null;
  const partnerProfile = activeMatch
    ? profiles.find((p) => p.id === activeMatch.partnerId)
    : undefined;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeMatchId]);

  useEffect(() => {
    setIcebreakers([]);
    setChatError(null);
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

  return (
    <div className="grid lg:grid-cols-12 gap-4 h-[calc(100vh-180px)] min-h-[520px] max-h-[760px]">
      {/* Match list */}
      <aside
        className={`lg:col-span-4 glass-panel rounded-3xl overflow-hidden flex flex-col ${
          activeMatch ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-white/10">
          <h2 className="font-display text-base font-bold text-white">
            Matches ({matches.length})
          </h2>
          <p className="text-xs text-[#a199b5]">
            Translating into {privateAccount.preferredLanguage}
          </p>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-white/6">
          {matches.map((match) => {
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
          })}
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
            <div className="p-3.5 sm:p-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectMatch(null)}
                  aria-label="Back to matches"
                  className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a199b5] hover:bg-white/10 hover:text-white"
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
                  <p className="font-display font-bold text-sm text-white truncate">
                    {activeMatch.partnerName}
                  </p>
                  <p className="text-xs text-[#a199b5] truncate">
                    {activeMatch.partnerCity}, {activeMatch.partnerCountry} · {activeMatch.partnerLanguage}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleIcebreakers}
                disabled={loadingIcebreakers}
                className="min-h-[38px] px-3 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-medium text-violet-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>{loadingIcebreakers ? 'Thinking…' : 'Openers'}</span>
              </button>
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
                    Tap Openers above for culturally warm ideas or write in your own language.
                  </p>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isMe = msg.senderRole === 'me';
                  const hasTranslation = Boolean(msg.translatedText);
                  const showingOriginal = Boolean(msg.id && showOriginalIds[msg.id]);
                  const displayedText =
                    hasTranslation && !showingOriginal ? msg.translatedText : msg.originalText;
                  const canTranslate =
                    !isMe &&
                    Boolean(msg.id) &&
                    msg.originalLang.toLowerCase() !==
                      privateAccount.preferredLanguage.toLowerCase();

                  return (
                    <div
                      key={msg.id || idx}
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

                      {!isMe && (hasTranslation || canTranslate) && msg.id && (
                        <div className="flex items-center gap-3 mt-1 px-1">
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
                          ) : (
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
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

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
              className="p-3 sm:p-4 border-t border-white/10 flex items-center gap-2.5"
            >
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
