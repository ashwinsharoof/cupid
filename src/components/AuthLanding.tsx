import { ArrowRight, Globe2, MessageSquareText, Radar, ShieldCheck } from 'lucide-react';
import { CURATED_PROFILES } from '../data/catalog';
import { AvatarPortrait } from './AvatarPortrait';

interface AuthLandingProps {
  onSignIn: () => void;
  loading: boolean;
  error: string | null;
}

export function AuthLanding({ onSignIn, loading, error }: AuthLandingProps) {
  const showcase = CURATED_PROFILES.slice(0, 3);

  return (
    <div className="min-h-screen cupid-canvas flex flex-col">
      {/* Minimal 3-zone top bar */}
      <header className="w-full max-w-7xl mx-auto px-5 md:px-10 h-16 flex items-center justify-between gap-8">
        <span className="font-display text-xl font-bold tracking-tight rose-violet-text whitespace-nowrap shrink-0">
          Cupid
        </span>
        <nav className="hidden md:flex items-center gap-7 text-sm text-[#a199b5]">
          <a href="#features" className="hover:text-[#f5f2fa] transition-colors whitespace-nowrap shrink-0">
            Radar Map
          </a>
          <a href="#features" className="hover:text-[#f5f2fa] transition-colors whitespace-nowrap shrink-0">
            Daily Status
          </a>
          <a href="#features" className="hover:text-[#f5f2fa] transition-colors whitespace-nowrap shrink-0">
            Translation
          </a>
          <a href="#features" className="hover:text-[#f5f2fa] transition-colors whitespace-nowrap shrink-0">
            Worldwide Pass
          </a>
        </nav>
        <button
          type="button"
          onClick={onSignIn}
          disabled={loading}
          className="px-4 py-2 min-h-[40px] rounded-xl text-sm font-medium text-white glass-subtle hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          Sign in
        </button>
      </header>

      {/* Main split hero */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-5 md:px-10 py-10 lg:py-16 grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
        <div className="lg:col-span-6 space-y-8">
          <div className="space-y-5">
            <p className="text-sm text-rose-300/90 font-medium tracking-wide">
              Global &amp; nearby dating · 50% off your first purchase
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#f5f2fa] leading-[1.06] [text-wrap:balance]">
              Meet verified singles nearby and across borders.
            </h1>
            <p className="text-base text-[#a199b5] leading-relaxed max-w-lg">
              Explore real connections on an interactive radar map, post a daily status mood, and chat naturally across languages with automatic translation.
            </p>
          </div>

          <div className="space-y-3 max-w-sm">
            <button
              type="button"
              onClick={onSignIn}
              disabled={loading}
              className="rose-violet-gradient w-full min-h-[52px] px-6 rounded-2xl text-white font-medium text-base inline-flex items-center justify-center gap-2.5 shadow-lg shadow-rose-950/40 hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-60"
            >
              {loading ? (
                <span>Connecting Google account…</span>
              ) : (
                <>
                  <span>Continue with Google</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
            {error && (
              <p className="text-sm text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}
            <p className="text-xs text-[#766d8c]">
              New accounts start with 5 free likes and 50% off their first upgrade or add-on.
            </p>
          </div>

          {/* Unboxed capability strip */}
          <div id="features" className="grid sm:grid-cols-2 gap-x-8 gap-y-5 pt-6 border-t border-white/10">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium text-[#f5f2fa]">
                <Radar className="w-4 h-4 text-rose-400 shrink-0" />
                <span>Nearby radar map</span>
              </div>
              <p className="text-xs text-[#a199b5] leading-relaxed">
                Switch smoothly from 2 km local rings to worldwide discovery pins.
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium text-[#f5f2fa]">
                <MessageSquareText className="w-4 h-4 text-violet-400 shrink-0" />
                <span>Built-in chat translation</span>
              </div>
              <p className="text-xs text-[#a199b5] leading-relaxed">
                Write in your language and read matches clearly without switching apps.
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium text-[#f5f2fa]">
                <Globe2 className="w-4 h-4 text-rose-300 shrink-0" />
                <span>Flexible INR plans</span>
              </div>
              <p className="text-xs text-[#a199b5] leading-relaxed">
                Weekly promos from ₹199, Monthly Gold at ₹999, or single add-ons from ₹99.
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium text-[#f5f2fa]">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Verified-first safety</span>
              </div>
              <p className="text-xs text-[#a199b5] leading-relaxed">
                Private account details stay isolated while public profiles stay clean.
              </p>
            </div>
          </div>
        </div>

        {/* Right visual portrait composition */}
        <div className="lg:col-span-6 relative">
          <div className="grid grid-cols-12 gap-4 items-end">
            <div className="col-span-7">
              <div className="relative aspect-[3/4] rounded-[28px] overflow-hidden border border-white/10 shadow-2xl shadow-black/60">
                <AvatarPortrait
                  src={showcase[0].photoUrl}
                  alt={`${showcase[0].displayName} in ${showcase[0].city}`}
                  initials={showcase[0].initials}
                  fallbackGradient={showcase[0].fallbackGradient}
                  className="w-full h-full"
                  showMonogramSize="lg"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-5 space-y-1">
                  <div className="flex items-center gap-1.5 text-lg font-display font-bold text-white">
                    <span>{showcase[0].displayName}, {showcase[0].age}</span>
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  </div>
                  <p className="text-xs text-white/80">
                    {showcase[0].city}, {showcase[0].country} · 2.4 km away
                  </p>
                  <p className="text-xs text-rose-200/90 pt-1 line-clamp-1">
                    {showcase[0].dailyStatusMood} — {showcase[0].dailyStatus}
                  </p>
                </div>
              </div>
            </div>

            <div className="col-span-5 space-y-4">
              {showcase.slice(1, 3).map((person) => (
                <div
                  key={person.id}
                  className="relative aspect-[3/4] rounded-[24px] overflow-hidden border border-white/10 shadow-xl shadow-black/50"
                >
                  <AvatarPortrait
                    src={person.photoUrl}
                    alt={`${person.displayName} in ${person.city}`}
                    initials={person.initials}
                    fallbackGradient={person.fallbackGradient}
                    className="w-full h-full"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3.5">
                    <p className="font-display font-semibold text-sm text-white">
                      {person.displayName}, {person.age}
                    </p>
                    <p className="text-xs text-white/75">
                      {person.city} · {person.language}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
