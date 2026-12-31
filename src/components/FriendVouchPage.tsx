import { useState } from 'react';
import type { User } from 'firebase/auth';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { ArrowLeft, CheckCircle2, HeartHandshake, Loader2, ShieldCheck } from 'lucide-react';
import { db } from '../firebase';
import {
  LIMITS,
  VOUCH_RELATIONSHIPS,
  type PublicProfileDoc,
  type VouchRelationship,
} from '../types';

interface FriendVouchPageProps {
  targetUid: string;
  targetName: string;
  authUser: User | null;
  currentUserProfile: PublicProfileDoc | null;
  onSignInGoogle: () => Promise<void>;
  onExit: () => void;
}

export function FriendVouchPage({
  targetUid,
  targetName,
  authUser,
  currentUserProfile,
  onSignInGoogle,
  onExit,
}: FriendVouchPageProps) {
  const [authorName, setAuthorName] = useState(
    currentUserProfile?.displayName || authUser?.displayName?.split(' ')[0] || '',
  );
  const [relationship, setRelationship] = useState<VouchRelationship>('Best friend');
  const [quote, setQuote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const safeTargetName = targetName.trim().slice(0, 60) || 'your friend';
  const isSelf = Boolean(authUser && authUser.uid === targetUid);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    if (isSelf) {
      setError('You cannot write a vouch for your own profile—share this link with a friend.');
      return;
    }
    const cleanAuthor = (authorName.trim() || currentUserProfile?.displayName || 'Friend').slice(
      0,
      60,
    );
    const cleanQuote = quote.trim().slice(0, LIMITS.vouchQuoteMax);
    if (cleanQuote.length < 10) {
      setError('Write at least 10 characters so matches get a real sense of them.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'vouches'), {
        targetUid,
        targetName: safeTargetName,
        authorUid: authUser.uid,
        authorName: cleanAuthor,
        relationship,
        quote: cleanQuote,
        createdAt: serverTimestamp(),
      });
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save vouch right now. Make sure the latest database rules are active.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen cupid-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-md glass-panel rounded-3xl p-6 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold">
              <HeartHandshake className="w-4 h-4" />
              <span>Friend Vouch</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-white">
              Vouch for {safeTargetName}
            </h1>
            <p className="text-xs text-[#a199b5] leading-relaxed">
              A quick honest note from someone who actually knows them builds way more trust than a bio alone.
            </p>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[38px] px-3 rounded-xl bg-white/6 hover:bg-white/12 text-xs text-[#c7badb] inline-flex items-center gap-1 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>App</span>
          </button>
        </div>

        {!targetUid ? (
          <div className="rounded-2xl bg-rose-500/12 border border-rose-500/30 p-4 text-xs text-rose-200">
            This vouch link is missing a profile ID. Ask your friend to copy their invite link again from their Cupid profile.
          </div>
        ) : submitted ? (
          <div className="py-4 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7 text-emerald-300" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-white">Vouch added!</h2>
              <p className="text-xs text-[#a199b5] leading-relaxed">
                Your note is now live on {safeTargetName}&apos;s profile to help real matches trust them faster.
              </p>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="rose-violet-gradient w-full min-h-[46px] rounded-2xl text-sm font-semibold text-white"
            >
              Back to Cupid
            </button>
          </div>
        ) : !authUser ? (
          <div className="space-y-4 pt-1">
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 flex items-start gap-2.5 text-xs text-[#c7badb]">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
              <p>
                We verify every vouch author with Google sign-in so profiles can never be boosted with fake anonymous quotes. Your email stays private.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onSignInGoogle()}
              className="rose-violet-gradient w-full min-h-[46px] rounded-2xl text-sm font-semibold text-white"
            >
              Continue with Google to vouch
            </button>
          </div>
        ) : isSelf ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-amber-500/12 border border-amber-400/30 p-4 text-xs text-amber-100 leading-relaxed">
              This is your own vouch link! Send it to a best friend, sibling, or colleague so they can add a short vouch note to your profile.
            </div>
            <button
              type="button"
              onClick={onExit}
              className="w-full min-h-[44px] rounded-2xl bg-white/10 hover:bg-white/15 text-sm font-medium text-white"
            >
              Back to Cupid
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#d8d1e6]">Your first name</span>
              <input
                type="text"
                maxLength={60}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="e.g. Rohan"
                className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-emerald-400/60"
                required
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#d8d1e6]">How do you know them?</span>
              <div className="grid grid-cols-2 gap-1.5">
                {VOUCH_RELATIONSHIPS.map((rel) => (
                  <button
                    key={rel}
                    type="button"
                    onClick={() => setRelationship(rel)}
                    className={`min-h-[38px] rounded-xl border text-xs font-medium transition-colors ${
                      relationship === rel
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                        : 'bg-white/4 border-white/10 text-[#c7badb] hover:bg-white/8'
                    }`}
                  >
                    {rel}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#d8d1e6]">Why should someone date them?</span>
                <span className="text-[#8e82a3] tabular-nums">
                  {quote.length}/{LIMITS.vouchQuoteMax}
                </span>
              </div>
              <textarea
                rows={4}
                maxLength={LIMITS.vouchQuoteMax}
                value={quote}
                onChange={(e) => {
                  setQuote(e.target.value);
                  setError(null);
                }}
                placeholder={`e.g. "Always makes time for friends, remembers the small details, and will plan the best street food walk."`}
                className="w-full rounded-xl bg-white/5 border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-[#766d8c] focus:outline-none focus:border-emerald-400/60 resize-none"
                required
              />
            </label>

            {error && (
              <p className="text-xs text-rose-300 bg-rose-500/12 border border-rose-500/30 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="rose-violet-gradient w-full min-h-[46px] rounded-2xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Posting vouch…</span>
                </>
              ) : (
                <>
                  <HeartHandshake className="w-4 h-4" />
                  <span>Post friend vouch</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
