import { useEffect, useRef, useState } from 'react';
import { Camera, Link2, Mic, Plane, Plus, Save, Square, Star, Trash2, X } from 'lucide-react';
import { recordVoiceClip } from '../lib/voiceIntro';
import { AvatarPortrait } from './AvatarPortrait';
import { VoiceIntroButton } from './VoiceIntroButton';
import {
  CONTINENTS,
  DRINKING_OPTIONS,
  EDUCATION_OPTIONS,
  GENDER_OPTIONS,
  INTENTIONS,
  INTERESTED_IN_OPTIONS,
  KIDS_OPTIONS,
  LANGUAGES,
  LIMITS,
  PETS_OPTIONS,
  PROMPT_QUESTIONS,
  RELIGION_OPTIONS,
  SMOKING_OPTIONS,
  ZODIAC_OPTIONS,
  type Continent,
  type Intention,
  type InterestedIn,
  type PublicProfileDoc,
} from '../types';

export interface EditProfilePayload {
  displayName: string;
  age: number;
  city: string;
  country: string;
  continent: Continent;
  language: string;
  intention: Intention;
  bio: string;
  photoUrl: string;
  photos: string[];
  interests: string[];
  gender: string;
  interestedIn: InterestedIn;
  occupation: string;
  education: string;
  religion: string;
  heightCm: number;
  smoking: string;
  drinking: string;
  pets: string;
  kids: string;
  zodiac: string;
  spokenLanguages: string[];
  motherTongue: string;
  promptQuestion: string;
  promptAnswer: string;
  timeZone: string;
  namePronunciation: string;
  voiceIntroData: string;
  voiceIntroDuration: number;
  travelCity: string;
  travelCountry: string;
  travelContinent: Continent | '';
  travelStartDate: string;
  travelEndDate: string;
}

const COMMON_TIME_ZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Bangkok',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Europe/London',
  'Europe/Lisbon',
  'Europe/Madrid',
  'Europe/Paris',
  'Europe/Rome',
  'Europe/Berlin',
  'America/New_York',
  'America/Toronto',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'Africa/Johannesburg',
  'Australia/Sydney',
  'Australia/Melbourne',
];

const MAX_PHOTO_DATA_URL_LEN = 125000;

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image processing is not available in this browser.'));
          return;
        }

        let maxDim = 520;
        let quality = 0.78;
        let output = '';

        for (let attempt = 0; attempt < 5; attempt++) {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          canvas.width = width;
          canvas.height = height;
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          output = canvas.toDataURL('image/jpeg', quality);
          if (output.length <= MAX_PHOTO_DATA_URL_LEN) {
            resolve(output);
            return;
          }
          maxDim = Math.round(maxDim * 0.78);
          quality = Math.max(0.45, quality - 0.1);
        }

        if (output.length <= 139000) {
          resolve(output);
        } else {
          reject(new Error('Image is still too large after compression. Try a smaller photo.'));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface EditProfileModalProps {
  profile: PublicProfileDoc;
  saving: boolean;
  saveError?: string | null;
  onClose: () => void;
  onSave: (payload: EditProfilePayload) => void;
}

export function EditProfileModal({
  profile,
  saving,
  saveError,
  onClose,
  onSave,
}: EditProfileModalProps) {
  const initialPhotos = (() => {
    const existing = Array.isArray(profile.photos)
      ? profile.photos.filter((u) => Boolean(u && u.trim()))
      : [];
    if (existing.length > 0) return existing.slice(0, LIMITS.photosMax);
    if (profile.photoUrl && profile.photoUrl.trim()) return [profile.photoUrl.trim()];
    return [];
  })();

  const [photos, setPhotos] = useState<string[]>(initialPhotos);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceIndexRef = useRef<number | null>(null);

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [age, setAge] = useState(String(profile.age));
  const [gender, setGender] = useState(profile.gender || '');
  const [interestedIn, setInterestedIn] = useState<InterestedIn>(
    profile.interestedIn || 'Everyone',
  );
  const [city, setCity] = useState(profile.city);
  const [country, setCountry] = useState(profile.country);
  const [continent, setContinent] = useState<Continent>(profile.continent);
  const [language, setLanguage] = useState(profile.language);
  const [intention, setIntention] = useState<Intention>(profile.intention);
  const [bio, setBio] = useState(profile.bio);
  const [interests, setInterests] = useState<string[]>(profile.interests || []);
  const [newInterest, setNewInterest] = useState('');

  const [occupation, setOccupation] = useState(profile.occupation || '');
  const [education, setEducation] = useState(profile.education || '');
  const [religion, setReligion] = useState(profile.religion || '');
  const [heightCm, setHeightCm] = useState(
    profile.heightCm && profile.heightCm > 0 ? String(profile.heightCm) : '',
  );
  const [smoking, setSmoking] = useState(profile.smoking || '');
  const [drinking, setDrinking] = useState(profile.drinking || '');
  const [pets, setPets] = useState(profile.pets || '');
  const [kids, setKids] = useState(profile.kids || '');
  const [zodiac, setZodiac] = useState(profile.zodiac || '');
  const [spokenLanguages, setSpokenLanguages] = useState<string[]>(
    profile.spokenLanguages?.length ? profile.spokenLanguages : [profile.language],
  );
  const [motherTongue, setMotherTongue] = useState(profile.motherTongue || '');
  const [promptQuestion, setPromptQuestion] = useState(
    profile.promptQuestion || PROMPT_QUESTIONS[0],
  );
  const [promptAnswer, setPromptAnswer] = useState(profile.promptAnswer || '');

  const [timeZone, setTimeZone] = useState(
    profile.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
  );
  const [namePronunciation, setNamePronunciation] = useState(profile.namePronunciation || '');
  const [voiceIntroData, setVoiceIntroData] = useState(profile.voiceIntroData || '');
  const [voiceIntroDuration, setVoiceIntroDuration] = useState(profile.voiceIntroDuration || 0);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef<{ stop: () => void } | null>(null);
  const recordTimerRef = useRef<number | null>(null);

  const [travelCity, setTravelCity] = useState(profile.travelCity || '');
  const [travelCountry, setTravelCountry] = useState(profile.travelCountry || '');
  const [travelContinent, setTravelContinent] = useState<Continent | ''>(
    profile.travelContinent || '',
  );
  const [travelStartDate, setTravelStartDate] = useState(profile.travelStartDate || '');
  const [travelEndDate, setTravelEndDate] = useState(profile.travelEndDate || '');

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
      recorderRef.current?.stop();
    };
  }, []);

  const handleToggleVoiceRecord = async () => {
    if (recordingVoice) {
      recorderRef.current?.stop();
      recorderRef.current = null;
      if (recordTimerRef.current !== null) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      setRecordingVoice(false);
      return;
    }

    setError(null);
    setRecordSeconds(0);
    try {
      const session = await recordVoiceClip(12);
      recorderRef.current = session;
      setRecordingVoice(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => Math.min(12, s + 1));
      }, 1000);

      const result = await session.promise;
      setVoiceIntroData(result.dataUrl);
      setVoiceIntroDuration(result.durationSec);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not record audio. Check mic permission.',
      );
    } finally {
      if (recordTimerRef.current !== null) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      recorderRef.current = null;
      setRecordingVoice(false);
    }
  };

  const openPhotoPicker = (replaceIdx: number | null) => {
    replaceIndexRef.current = replaceIdx;
    fileInputRef.current?.click();
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please pick a valid image file (JPG, PNG, or WebP).');
      return;
    }
    setUploadingPhoto(true);
    setError(null);
    try {
      const dataUrl = await compressImageFile(file);
      const replaceIdx = replaceIndexRef.current;
      replaceIndexRef.current = null;
      setPhotos((prev) => {
        if (replaceIdx !== null && replaceIdx >= 0 && replaceIdx < prev.length) {
          const next = [...prev];
          next[replaceIdx] = dataUrl;
          return next;
        }
        if (prev.length >= LIMITS.photosMax) return prev;
        return [...prev, dataUrl];
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleAddPhotoUrl = () => {
    const trimmed = photoUrlInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/')) {
      setError('Image URL must start with https:// or http://');
      return;
    }
    if (trimmed.length > 600) {
      setError('Image URL is too long.');
      return;
    }
    if (photos.length >= LIMITS.photosMax) {
      setError(`You can keep up to ${LIMITS.photosMax} profile photos.`);
      return;
    }
    setPhotos((prev) => [...prev, trimmed]);
    setPhotoUrlInput('');
    setShowUrlInput(false);
    setError(null);
  };

  const handleSetMainPhoto = (index: number) => {
    setPhotos((prev) => {
      if (index <= 0 || index >= prev.length) return prev;
      const chosen = prev[index];
      return [chosen, ...prev.filter((_, i) => i !== index)];
    });
  };

  const handleRemovePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddInterest = () => {
    const cleaned = newInterest.trim().slice(0, 28);
    if (!cleaned) return;
    if (interests.length >= LIMITS.interestsMax) {
      setError(`You can add up to ${LIMITS.interestsMax} interests.`);
      return;
    }
    if (interests.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      setNewInterest('');
      return;
    }
    setInterests((prev) => [...prev, cleaned]);
    setNewInterest('');
    setError(null);
  };

  const toggleLanguage = (lang: string) => {
    setSpokenLanguages((prev) => {
      if (prev.includes(lang)) {
        return prev.length > 1 ? prev.filter((item) => item !== lang) : prev;
      }
      if (prev.length >= LIMITS.spokenLanguagesMax) return prev;
      return [...prev, lang];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAge = Number(age);
    if (!displayName.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!Number.isInteger(parsedAge) || parsedAge < LIMITS.ageMin || parsedAge > LIMITS.ageMax) {
      setError('Age must be a whole number between 18 and 99.');
      return;
    }
    if (!city.trim() || !country.trim()) {
      setError('City and country are required.');
      return;
    }

    let parsedHeight = 0;
    if (heightCm.trim()) {
      const h = Number(heightCm);
      if (!Number.isInteger(h) || h < LIMITS.heightMin || h > LIMITS.heightMax) {
        setError('Height must be between 120 cm and 230 cm (or leave blank).');
        return;
      }
      parsedHeight = h;
    }

    setError(null);
    const trimmedPhotos = photos.slice(0, LIMITS.photosMax);
    onSave({
      displayName: displayName.trim().slice(0, LIMITS.displayNameMax),
      age: parsedAge,
      city: city.trim().slice(0, LIMITS.cityMax),
      country: country.trim().slice(0, LIMITS.countryMax),
      continent,
      language,
      intention,
      bio: bio.trim().slice(0, LIMITS.bioMax),
      photoUrl: trimmedPhotos[0] || '',
      photos: trimmedPhotos,
      interests: interests.slice(0, LIMITS.interestsMax),
      gender: gender.slice(0, 32),
      interestedIn,
      occupation: occupation.trim().slice(0, LIMITS.occupationMax),
      education: education.slice(0, 60),
      religion: religion.slice(0, 40),
      heightCm: parsedHeight,
      smoking: smoking.slice(0, 30),
      drinking: drinking.slice(0, 30),
      pets: pets.slice(0, 30),
      kids: kids.slice(0, 40),
      zodiac: zodiac.slice(0, 24),
      spokenLanguages: spokenLanguages.slice(0, LIMITS.spokenLanguagesMax),
      motherTongue: motherTongue.trim().slice(0, LIMITS.motherTongueMax),
      promptQuestion: promptAnswer.trim() ? promptQuestion.slice(0, 100) : '',
      promptAnswer: promptAnswer.trim().slice(0, LIMITS.promptAnswerMax),
      timeZone: timeZone.trim().slice(0, LIMITS.timeZoneMax),
      namePronunciation: namePronunciation.trim().slice(0, LIMITS.pronunciationMax),
      voiceIntroData: voiceIntroData.slice(0, LIMITS.voiceIntroMax),
      voiceIntroDuration: voiceIntroData
        ? Math.min(LIMITS.voiceDurationMax, Math.max(0, Math.round(voiceIntroDuration)))
        : 0,
      travelCity: travelCity.trim().slice(0, LIMITS.cityMax),
      travelCountry: travelCountry.trim().slice(0, LIMITS.countryMax),
      travelContinent: travelCity.trim() ? travelContinent : '',
      travelStartDate: travelCity.trim() ? travelStartDate.slice(0, 10) : '',
      travelEndDate: travelCity.trim() ? travelEndDate.slice(0, 10) : '',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="glass-panel rounded-t-3xl sm:rounded-3xl w-full max-w-2xl max-h-[92vh] flex flex-col animate-sheet-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 sm:p-6 border-b border-white/10 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-0.5">
            <h2 className="font-display text-xl font-bold text-[#f5f2fa]">
              Edit profile
            </h2>
            <p className="text-xs text-[#a199b5]">
              Add background, cultural, lifestyle, and prompt details so global matches get to know you faster.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit profile"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a199b5] hover:bg-white/10 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Profile Photos */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">
                  Profile photos
                </h3>
                <p className="text-[11px] text-[#a199b5]">
                  Up to {LIMITS.photosMax} photos · First photo is your main profile photo
                </p>
              </div>
              {photos.length < LIMITS.photosMax && (
                <button
                  type="button"
                  onClick={() => setShowUrlInput((prev) => !prev)}
                  className="text-xs font-medium text-fuchsia-300 hover:text-fuchsia-200 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{showUrlInput ? 'Hide URL' : 'Add URL'}</span>
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoFileChange}
              className="hidden"
            />

            <div className="grid grid-cols-3 gap-2.5">
              {photos.map((src, idx) => (
                <div
                  key={`${idx}-${src.slice(-16)}`}
                  className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-white/15 bg-[#160b21] group"
                >
                  <AvatarPortrait
                    src={src}
                    alt={`Profile photo ${idx + 1}`}
                    initials={displayName.slice(0, 2).toUpperCase() || 'ME'}
                    fallbackGradient="linear-gradient(135deg, #f52095, #8b2cf5)"
                    className="w-full h-full"
                    showMonogramSize="sm"
                  />

                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35 flex flex-col justify-between p-1.5">
                    <div className="flex items-center justify-between gap-1">
                      {idx === 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/85 text-[10px] font-semibold text-white">
                          Main
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetMainPhoto(idx)}
                          aria-label="Set as main photo"
                          title="Set as main photo"
                          className="w-7 h-7 rounded-full bg-black/55 hover:bg-amber-400/90 text-white flex items-center justify-center transition-colors"
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(idx)}
                        aria-label={`Remove photo ${idx + 1}`}
                        className="w-7 h-7 rounded-full bg-black/55 hover:bg-rose-500/90 text-white flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => openPhotoPicker(idx)}
                      className="w-full py-1 rounded-lg bg-black/60 hover:bg-black/80 text-[10px] font-medium text-white inline-flex items-center justify-center gap-1 transition-colors"
                    >
                      <Camera className="w-3 h-3" />
                      <span>Replace</span>
                    </button>
                  </div>
                </div>
              ))}

              {photos.length < LIMITS.photosMax && (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => openPhotoPicker(null)}
                  className="aspect-[3/4] rounded-2xl border border-dashed border-fuchsia-400/45 bg-white/4 hover:bg-fuchsia-500/10 flex flex-col items-center justify-center gap-1.5 text-fuchsia-200 transition-colors disabled:opacity-50"
                >
                  <span className="w-9 h-9 rounded-full rose-violet-gradient flex items-center justify-center text-white">
                    <Plus className="w-4 h-4" />
                  </span>
                  <span className="text-[11px] font-medium">
                    {uploadingPhoto ? 'Optimizing…' : 'Add photo'}
                  </span>
                </button>
              )}
            </div>

            {showUrlInput && photos.length < LIMITS.photosMax && (
              <div className="flex gap-2">
                <input
                  type="url"
                  value={photoUrlInput}
                  onChange={(e) => setPhotoUrlInput(e.target.value)}
                  placeholder="https://example.com/your-photo.jpg"
                  className="flex-1 min-h-[42px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-xs text-white focus:outline-none focus:border-fuchsia-400/70"
                />
                <button
                  type="button"
                  onClick={handleAddPhotoUrl}
                  className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/18 border border-white/12 text-xs font-medium text-white"
                >
                  Add
                </button>
              </div>
            )}
          </section>

          {/* Basics */}
          <section className="space-y-3.5 pt-5 border-t border-white/10">
            <h3 className="font-display text-sm font-semibold text-white">Basics</h3>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
              <label className="sm:col-span-3 block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Display name</span>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={LIMITS.displayNameMax}
                  className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-rose-400/70"
                />
              </label>
              <label className="sm:col-span-1 block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Age</span>
                <input
                  type="number"
                  min={18}
                  max={99}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-3 text-sm text-white tabular-nums focus:outline-none focus:border-rose-400/70"
                />
              </label>
              <label className="sm:col-span-2 block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Gender</span>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-rose-400/70"
                >
                  <option value="">Not specified</option>
                  {GENDER_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">City</span>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  maxLength={LIMITS.cityMax}
                  className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-rose-400/70"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Country</span>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  maxLength={LIMITS.countryMax}
                  className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-rose-400/70"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Region</span>
                <select
                  value={continent}
                  onChange={(e) => setContinent(e.target.value as Continent)}
                  className="w-full min-h-[44px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-rose-400/70"
                >
                  {CONTINENTS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-[#a199b5]">Relationship goal</span>
              <div className="grid grid-cols-2 gap-2">
                {INTENTIONS.map((item) => {
                  const active = intention === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setIntention(item)}
                      className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-medium text-left border transition-colors ${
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

            <div className="space-y-2">
              <span className="text-xs font-medium text-[#a199b5] block">
                Prefer to date
              </span>
              <div className="grid grid-cols-3 gap-2">
                {INTERESTED_IN_OPTIONS.map((option) => {
                  const active = interestedIn === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setInterestedIn(option)}
                      className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                        active
                          ? 'rose-violet-gradient border-transparent text-white'
                          : 'bg-white/5 border-white/10 text-[#a199b5] hover:text-white'
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Background & Culture */}
          <section className="space-y-3.5 pt-5 border-t border-white/10">
            <h3 className="font-display text-sm font-semibold text-white">
              Background &amp; culture
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Occupation</span>
                <input
                  type="text"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  maxLength={LIMITS.occupationMax}
                  placeholder="e.g. Architect, Designer, Doctor"
                  className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-rose-400/70"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Education</span>
                <select
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-rose-400/70"
                >
                  <option value="">Not specified</option>
                  {EDUCATION_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Religion</span>
                <select
                  value={religion}
                  onChange={(e) => setReligion(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-rose-400/70"
                >
                  <option value="">Not specified</option>
                  {RELIGION_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Height (cm)</span>
                <input
                  type="number"
                  min={120}
                  max={230}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  placeholder="e.g. 172"
                  className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white tabular-nums focus:outline-none focus:border-rose-400/70"
                />
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#a199b5]">
                <span>Primary &amp; spoken languages</span>
                <span className="tabular-nums">
                  {spokenLanguages.length}/{LIMITS.spokenLanguagesMax}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {LANGUAGES.map((lang) => {
                  const active = spokenLanguages.includes(lang);
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => {
                        toggleLanguage(lang);
                        if (!active && spokenLanguages.length === 0) setLanguage(lang);
                      }}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-violet-500/25 border-violet-400/50 text-white'
                          : 'bg-white/5 border-white/10 text-[#a199b5] hover:text-white'
                      }`}
                    >
                      {lang}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#a199b5]">Primary profile language</span>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-rose-400/70"
                  >
                    {LANGUAGES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#a199b5]">Mother tongue</span>
                  <input
                    type="text"
                    value={motherTongue}
                    onChange={(e) => setMotherTongue(e.target.value)}
                    maxLength={LIMITS.motherTongueMax}
                    placeholder="e.g. Malayalam, Tamil, Hindi"
                    className="w-full min-h-[42px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white placeholder:text-[#766d8c] focus:outline-none focus:border-rose-400/70"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Lifestyle & Habits */}
          <section className="space-y-3.5 pt-5 border-t border-white/10">
            <h3 className="font-display text-sm font-semibold text-white">
              Lifestyle &amp; habits
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Smoking</span>
                <select
                  value={smoking}
                  onChange={(e) => setSmoking(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-rose-400/70"
                >
                  <option value="">Not specified</option>
                  {SMOKING_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Drinking</span>
                <select
                  value={drinking}
                  onChange={(e) => setDrinking(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-rose-400/70"
                >
                  <option value="">Not specified</option>
                  {DRINKING_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Pets</span>
                <select
                  value={pets}
                  onChange={(e) => setPets(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-rose-400/70"
                >
                  <option value="">Not specified</option>
                  {PETS_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5 col-span-2 sm:col-span-2">
                <span className="text-xs font-medium text-[#a199b5]">Family / children</span>
                <select
                  value={kids}
                  onChange={(e) => setKids(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-rose-400/70"
                >
                  <option value="">Not specified</option>
                  {KIDS_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5 col-span-2 sm:col-span-1">
                <span className="text-xs font-medium text-[#a199b5]">Zodiac</span>
                <select
                  value={zodiac}
                  onChange={(e) => setZodiac(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-rose-400/70"
                >
                  <option value="">Not specified</option>
                  {ZODIAC_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {/* Bio, Prompt & Interests */}
          <section className="space-y-4 pt-5 border-t border-white/10">
            <h3 className="font-display text-sm font-semibold text-white">
              About, prompt &amp; interests
            </h3>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#a199b5]">
                <span>Bio</span>
                <span className="tabular-nums">
                  {bio.length}/{LIMITS.bioMax}
                </span>
              </div>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={LIMITS.bioMax}
                rows={3}
                placeholder="Share what makes your weekends memorable…"
                className="w-full rounded-2xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white focus:outline-none focus:border-rose-400/70 resize-none"
              />
            </label>

            <div className="space-y-2">
              <span className="text-xs font-medium text-[#a199b5]">Featured prompt</span>
              <select
                value={promptQuestion}
                onChange={(e) => setPromptQuestion(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-rose-400/70"
              >
                {PROMPT_QUESTIONS.map((q) => (
                  <option key={q} value={q}>
                    {q}
                  </option>
                ))}
              </select>
              <textarea
                value={promptAnswer}
                onChange={(e) => setPromptAnswer(e.target.value)}
                maxLength={LIMITS.promptAnswerMax}
                rows={2}
                placeholder="Write a warm, specific answer to spark better conversations…"
                className="w-full rounded-2xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-rose-400/70 resize-none"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#a199b5]">
                <span>Interests</span>
                <span className="tabular-nums">
                  {interests.length}/{LIMITS.interestsMax}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newInterest}
                  onChange={(e) => setNewInterest(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddInterest();
                    }
                  }}
                  maxLength={28}
                  placeholder="Add interest (e.g. Vinyl, Hiking)"
                  className="flex-1 min-h-[42px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-rose-400/70"
                />
                <button
                  type="button"
                  onClick={handleAddInterest}
                  className="min-h-[42px] px-3.5 rounded-xl bg-white/10 hover:bg-white/16 border border-white/12 text-xs font-medium text-white inline-flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
              </div>
              {interests.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {interests.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() =>
                        setInterests((prev) => prev.filter((x) => x !== item))
                      }
                      className="min-h-[34px] px-3 rounded-lg bg-white/8 hover:bg-rose-500/20 border border-white/10 text-xs text-[#e6e0f0] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>{item}</span>
                      <X className="w-3 h-3 text-[#a199b5]" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Voice Intro & Name Pronunciation */}
          <section className="space-y-3.5 pt-5 border-t border-white/10">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">
                  Voice intro &amp; pronunciation
                </h3>
                <p className="text-[11px] text-[#a199b5]">
                  Record up to 12 seconds so matches hear your voice before saying hello.
                </p>
              </div>
              {voiceIntroData && (
                <button
                  type="button"
                  onClick={() => {
                    setVoiceIntroData('');
                    setVoiceIntroDuration(0);
                  }}
                  className="text-xs text-rose-300 hover:text-rose-200 whitespace-nowrap"
                >
                  Clear clip
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleVoiceRecord}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                  recordingVoice
                    ? 'bg-rose-500 text-white'
                    : 'bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border border-fuchsia-400/35 text-white'
                }`}
              >
                {recordingVoice ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-white" />
                    <span className="tabular-nums">Stop recording ({recordSeconds}s / 12s)</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4 text-fuchsia-300" />
                    <span>{voiceIntroData ? 'Re-record voice intro' : 'Record voice intro'}</span>
                  </>
                )}
              </button>
            </div>

            {(voiceIntroData || namePronunciation.trim()) && (
              <VoiceIntroButton
                displayName={displayName || profile.displayName}
                city={city || profile.city}
                pronunciation={namePronunciation.trim()}
                audioData={voiceIntroData || undefined}
                durationSec={voiceIntroDuration || undefined}
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">
                  How to pronounce your name
                </span>
                <input
                  type="text"
                  value={namePronunciation}
                  onChange={(e) => setNamePronunciation(e.target.value)}
                  maxLength={LIMITS.pronunciationMax}
                  placeholder="e.g. Ah-nahn-yah"
                  className="w-full min-h-[42px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white placeholder:text-[#766d8c] focus:outline-none focus:border-rose-400/70"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Your time zone</span>
                <select
                  value={timeZone}
                  onChange={(e) => setTimeZone(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-rose-400/70"
                >
                  {!COMMON_TIME_ZONES.includes(timeZone) && timeZone && (
                    <option value={timeZone}>{timeZone}</option>
                  )}
                  {COMMON_TIME_ZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {/* Travel Mode & Upcoming Trip */}
          <section className="space-y-3.5 pt-5 border-t border-white/10">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Plane className="w-4 h-4 text-amber-300" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    Travel mode &amp; upcoming trip
                  </h3>
                  <p className="text-[11px] text-[#a199b5]">
                    Share where you are heading next to match with locals before you land.
                  </p>
                </div>
              </div>
              {(travelCity || travelCountry || travelStartDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setTravelCity('');
                    setTravelCountry('');
                    setTravelContinent('');
                    setTravelStartDate('');
                    setTravelEndDate('');
                  }}
                  className="text-xs text-rose-300 hover:text-rose-200 whitespace-nowrap"
                >
                  Clear trip
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Destination city</span>
                <input
                  type="text"
                  value={travelCity}
                  onChange={(e) => setTravelCity(e.target.value)}
                  maxLength={LIMITS.cityMax}
                  placeholder="e.g. Kyoto"
                  className="w-full min-h-[42px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white placeholder:text-[#766d8c] focus:outline-none focus:border-rose-400/70"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Country</span>
                <input
                  type="text"
                  value={travelCountry}
                  onChange={(e) => setTravelCountry(e.target.value)}
                  maxLength={LIMITS.countryMax}
                  placeholder="e.g. Japan"
                  className="w-full min-h-[42px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white placeholder:text-[#766d8c] focus:outline-none focus:border-rose-400/70"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Region</span>
                <select
                  value={travelContinent}
                  onChange={(e) => setTravelContinent(e.target.value as Continent | '')}
                  className="w-full min-h-[42px] rounded-xl bg-[#161022] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-rose-400/70"
                >
                  <option value="">Select region</option>
                  {CONTINENTS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Arrival date</span>
                <input
                  type="date"
                  value={travelStartDate}
                  onChange={(e) => setTravelStartDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-rose-400/70"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#a199b5]">Departure date</span>
                <input
                  type="date"
                  value={travelEndDate}
                  onChange={(e) => setTravelEndDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-rose-400/70"
                />
              </label>
            </div>
          </section>

          {(error || saveError) && (
            <p className="text-sm text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
              {error || saveError}
            </p>
          )}

          <div className="flex items-center gap-3 pt-2 sticky bottom-0 bg-[#120d1c]/95 -mx-5 sm:-mx-6 px-5 sm:px-6 py-4 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-5 rounded-2xl text-sm font-medium text-[#a199b5] bg-white/5 hover:bg-white/10 hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rose-violet-gradient flex-1 min-h-[46px] rounded-2xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving…' : 'Save profile'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
