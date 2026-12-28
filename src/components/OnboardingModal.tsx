import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import {
  CONTINENTS,
  INTENTIONS,
  INTERESTED_IN_OPTIONS,
  LANGUAGES,
  LIMITS,
  STATUS_MOODS,
  type Continent,
  type Intention,
  type InterestedIn,
} from '../types';

export interface OnboardingPayload {
  displayName: string;
  age: number;
  city: string;
  country: string;
  continent: Continent;
  language: string;
  interestedIn: InterestedIn;
  intention: Intention;
  bio: string;
  dailyStatus: string;
  dailyStatusMood: string;
}

interface OnboardingModalProps {
  defaultName: string;
  email: string;
  submitting: boolean;
  error: string | null;
  onSubmit: (payload: OnboardingPayload) => void;
}

export function OnboardingModal({
  defaultName,
  email,
  submitting,
  error,
  onSubmit,
}: OnboardingModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [displayName, setDisplayName] = useState(defaultName.slice(0, LIMITS.displayNameMax));
  const [age, setAge] = useState('25');
  const [city, setCity] = useState('Mumbai');
  const [country, setCountry] = useState('India');
  const [continent, setContinent] = useState<Continent>('Asia');
  const [language, setLanguage] = useState('English');
  const [interestedIn, setInterestedIn] = useState<InterestedIn | ''>('');
  const [intention, setIntention] = useState<Intention>('Long-term relationship');
  const [bio, setBio] = useState('');
  const [dailyStatus, setDailyStatus] = useState('');
  const [dailyStatusMood, setDailyStatusMood] = useState(STATUS_MOODS[0]);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleNext = () => {
    const parsedAge = Number(age);
    if (!displayName.trim()) {
      setLocalError('Please enter your first name.');
      return;
    }
    if (!Number.isInteger(parsedAge) || parsedAge < LIMITS.ageMin || parsedAge > LIMITS.ageMax) {
      setLocalError('Age must be a whole number between 18 and 99.');
      return;
    }
    if (!city.trim() || !country.trim()) {
      setLocalError('Please add your city and country.');
      return;
    }
    if (!interestedIn) {
      setLocalError('Please select who you prefer to date.');
      return;
    }
    setLocalError(null);
    setStep(2);
  };

  const handleComplete = (e: React.FormEvent) => {
    e.preventDefault();
    if (!interestedIn) {
      setStep(1);
      setLocalError('Please select who you prefer to date.');
      return;
    }
    setLocalError(null);
    onSubmit({
      displayName: displayName.trim().slice(0, LIMITS.displayNameMax),
      age: Number(age),
      city: city.trim().slice(0, LIMITS.cityMax),
      country: country.trim().slice(0, LIMITS.countryMax),
      continent,
      language,
      interestedIn,
      intention,
      bio: bio.trim().slice(0, LIMITS.bioMax),
      dailyStatus: dailyStatus.trim().slice(0, LIMITS.statusMax),
      dailyStatusMood: dailyStatus.trim() ? dailyStatusMood : '',
    });
  };

  return (
    <div className="min-h-screen cupid-canvas flex items-center justify-center p-5">
      <div className="glass-panel rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-6 animate-sheet-up">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-rose-300">
            Step {step} of 2 · {email}
          </p>
          <h1 className="font-display text-2xl font-bold text-[#f5f2fa]">
            {step === 1 ? 'Create your Cupid profile' : 'Intentions & first daily status'}
          </h1>
          <p className="text-sm text-[#a199b5]">
            {step === 1
              ? 'We will unlock 5 free likes and your 50% first-purchase welcome offer automatically.'
              : 'Let nearby and global matches know what you are open to right now.'}
          </p>
        </div>

        <form onSubmit={handleComplete} className="space-y-5">
          {step === 1 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <label className="col-span-2 block space-y-1.5">
                  <span className="text-xs font-medium text-[#a199b5]">Name</span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    maxLength={LIMITS.displayNameMax}
                    className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-[#f5f2fa] focus:outline-none focus:border-rose-400/70"
                    placeholder="Your first name"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#a199b5]">Age</span>
                  <input
                    type="number"
                    min={18}
                    max={99}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-[#f5f2fa] tabular-nums focus:outline-none focus:border-rose-400/70"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#a199b5]">City</span>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    maxLength={LIMITS.cityMax}
                    className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-[#f5f2fa] focus:outline-none focus:border-rose-400/70"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#a199b5]">Country</span>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    maxLength={LIMITS.countryMax}
                    className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-[#f5f2fa] focus:outline-none focus:border-rose-400/70"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#a199b5]">Region</span>
                  <select
                    value={continent}
                    onChange={(e) => setContinent(e.target.value as Continent)}
                    className="w-full min-h-[44px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-[#f5f2fa] focus:outline-none focus:border-rose-400/70"
                  >
                    {CONTINENTS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#a199b5]">Preferred language</span>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-[#f5f2fa] focus:outline-none focus:border-rose-400/70"
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-[#a199b5] block">
                  Who would you like to date?
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {INTERESTED_IN_OPTIONS.map((option) => {
                    const active = interestedIn === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          setInterestedIn(option);
                          setLocalError(null);
                        }}
                        className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition-all ${
                          active
                            ? 'rose-violet-gradient border-transparent text-white shadow-md shadow-fuchsia-950/50'
                            : 'bg-white/5 border-white/10 text-[#a199b5] hover:text-white hover:bg-white/10'
                        }`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <span className="text-xs font-medium text-[#a199b5]">What brings you here?</span>
                <div className="grid grid-cols-2 gap-2">
                  {INTENTIONS.map((item) => {
                    const active = intention === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setIntention(item)}
                        className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-left transition-colors border ${
                          active
                            ? 'bg-rose-500/20 border-rose-400/50 text-white'
                            : 'bg-white/5 border-white/10 text-[#a199b5] hover:text-white'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Short bio (optional)</span>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={LIMITS.bioMax}
                  rows={2}
                  placeholder="Share a favorite cafe, trip, or weekend ritual..."
                  className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-[#f5f2fa] focus:outline-none focus:border-rose-400/70 resize-none"
                />
              </label>

              <div className="space-y-2">
                <span className="text-xs font-medium text-[#a199b5]">
                  Daily status (optional · visible on radar)
                </span>
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {STATUS_MOODS.map((mood) => (
                    <button
                      key={mood}
                      type="button"
                      onClick={() => setDailyStatusMood(mood)}
                      className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        dailyStatusMood === mood
                          ? 'bg-violet-500/25 text-white border border-violet-400/50'
                          : 'bg-white/5 text-[#a199b5] border border-white/10 hover:text-white'
                      }`}
                    >
                      {mood}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={dailyStatus}
                  onChange={(e) => setDailyStatus(e.target.value)}
                  maxLength={LIMITS.statusMax}
                  placeholder="e.g. Grabbing cold brew near Indiranagar at 6pm"
                  className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-[#f5f2fa] focus:outline-none focus:border-rose-400/70"
                />
              </div>
            </div>
          )}

          {(localError || error) && (
            <p className="text-sm text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
              {localError || error}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            {step === 2 && (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[48px] px-5 rounded-2xl text-sm font-medium text-[#a199b5] bg-white/5 hover:bg-white/10 hover:text-white transition-colors"
              >
                Back
              </button>
            )}
            {step === 1 ? (
              <button
                type="button"
                onClick={handleNext}
                className="rose-violet-gradient flex-1 min-h-[48px] rounded-2xl text-sm font-medium text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
              >
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="rose-violet-gradient flex-1 min-h-[48px] rounded-2xl text-sm font-medium text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                <span>{submitting ? 'Saving profile…' : 'Enter Cupid'}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
