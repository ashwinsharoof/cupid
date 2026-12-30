import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  FileImage,
  Loader2,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type { PublicProfileDoc, VerificationAiResult, VerificationRequestDoc } from '../types';

export interface VerificationSubmission {
  selfieFileName: string;
  passportFileName: string;
  passportLast4: string;
  aiResult: VerificationAiResult;
}

interface VerificationModalProps {
  existingRequest: VerificationRequestDoc | null;
  currentUserProfile: PublicProfileDoc;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (submission: VerificationSubmission) => Promise<void>;
}

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

async function compressImageToDataUrl(file: File, maxDim = 1024, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function VerificationModal({
  existingRequest,
  currentUserProfile,
  submitting,
  onClose,
  onSubmit,
}: VerificationModalProps) {
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const [passportFile, setPassportFile] = useState<File | null>(null);
  const [passportPreview, setPassportPreview] = useState<string | null>(null);
  const [revealPassport, setRevealPassport] = useState(false);
  const [passportLast4, setPassportLast4] = useState(existingRequest?.passportLast4 || '');
  const [checking, setChecking] = useState(false);
  const [aiResult, setAiResult] = useState<VerificationAiResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (selfiePreview) URL.revokeObjectURL(selfiePreview);
      if (passportPreview) URL.revokeObjectURL(passportPreview);
    };
  }, [selfiePreview, passportPreview]);

  const validateAndSelect = (
    file: File | undefined,
    kind: 'selfie' | 'passport',
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a valid JPG, PNG, or WebP image file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Image must be 10 MB or smaller.');
      return;
    }
    setError(null);
    setAiResult(null);
    const url = URL.createObjectURL(file);
    if (kind === 'selfie') {
      if (selfiePreview) URL.revokeObjectURL(selfiePreview);
      setSelfieFile(file);
      setSelfiePreview(url);
    } else {
      if (passportPreview) URL.revokeObjectURL(passportPreview);
      setPassportFile(file);
      setPassportPreview(url);
      setRevealPassport(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selfieFile || !passportFile) {
      setError('Please upload both a live selfie and your passport photo page.');
      return;
    }
    const cleanLast4 = passportLast4.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase();
    setError(null);
    setChecking(true);

    try {
      const [selfieDataUrl, passportDataUrl] = await Promise.all([
        compressImageToDataUrl(selfieFile),
        compressImageToDataUrl(passportFile),
      ]);

      const res = await fetch('/api/verify-identity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selfieDataUrl,
          passportDataUrl,
          passportLast4: cleanLast4,
          profile: {
            displayName: currentUserProfile.displayName,
            age: currentUserProfile.age,
            country: currentUserProfile.country,
            city: currentUserProfile.city,
          },
        }),
      });

      const data = (await res.json()) as VerificationAiResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not run identity verification right now.');
      }

      setAiResult(data);
      const finalLast4 = (cleanLast4 || data.extractedLast4 || '')
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 4)
        .toUpperCase();

      await onSubmit({
        selfieFileName: selfieFile.name.slice(0, 120),
        passportFileName: passportFile.name.slice(0, 120),
        passportLast4: finalLast4,
        aiResult: data,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification check failed. Please try again.');
    } finally {
      setChecking(false);
    }
  };

  const isBusy = checking || submitting;

  const checkRows = aiResult
    ? [
        { label: 'Passport document readable & valid', ok: aiResult.passportValid },
        { label: 'Live selfie clear & unobstructed', ok: aiResult.selfieValid },
        { label: 'Selfie matches passport photo', ok: aiResult.faceMatch },
        { label: 'Profile details match document', ok: aiResult.detailsMatch },
      ]
    : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => !isBusy && onClose()}
    >
      <div
        className="glass-panel rounded-t-3xl sm:rounded-3xl w-full max-w-xl max-h-[92vh] flex flex-col animate-sheet-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 sm:p-6 border-b border-white/10 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>AI identity verification</span>
            </div>
            <h2 className="font-display text-xl font-bold text-[#f5f2fa]">
              Verify with selfie &amp; passport
            </h2>
            <p className="text-xs text-[#a199b5] leading-relaxed">
              We automatically check your passport, confirm your selfie is live and matches your passport photo, and compare your profile details.
            </p>
          </div>
          {!isBusy && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close verification modal"
              className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a199b5] hover:bg-white/10 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {aiResult ? (
          <div className="overflow-y-auto p-5 sm:p-6 space-y-5">
            <div
              className={`rounded-2xl p-4 border flex items-start gap-3 ${
                aiResult.status === 'verified'
                  ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-100'
                  : aiResult.status === 'rejected'
                    ? 'bg-rose-500/12 border-rose-400/35 text-rose-100'
                    : 'bg-amber-500/12 border-amber-400/35 text-amber-100'
              }`}
            >
              {aiResult.status === 'verified' ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-300 shrink-0 mt-0.5" />
              ) : aiResult.status === 'rejected' ? (
                <XCircle className="w-6 h-6 text-rose-300 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-amber-300 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display font-bold text-base text-white">
                    {aiResult.status === 'verified'
                      ? 'Verification checks passed'
                      : aiResult.status === 'rejected'
                        ? 'Verification could not pass'
                        : 'Submitted for manual review'}
                  </h3>
                  <span className="text-xs font-semibold tabular-nums text-white/85">
                    {aiResult.confidence}% confidence
                  </span>
                </div>
                <p className="text-xs leading-relaxed opacity-90">{aiResult.summary}</p>
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2.5">
              <p className="text-xs font-semibold text-white">Automated check breakdown</p>
              <ul className="space-y-2">
                {checkRows.map((row) => (
                  <li key={row.label} className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-[#d8d1e6]">{row.label}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                        row.ok ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {row.ok ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Pass</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Mismatch</span>
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {(aiResult.extractedName || aiResult.extractedCountry || aiResult.extractedAge) && (
              <div className="bg-white/5 border border-white/10 rounded-2xl p-4 grid grid-cols-3 gap-3 text-xs">
                <div>
                  <p className="text-[#8e82a3]">Detected name</p>
                  <p className="text-white font-medium mt-0.5 truncate">
                    {aiResult.extractedName || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[#8e82a3]">Country</p>
                  <p className="text-white font-medium mt-0.5 truncate">
                    {aiResult.extractedCountry || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[#8e82a3]">Age / DOB</p>
                  <p className="text-white font-medium mt-0.5 truncate tabular-nums">
                    {aiResult.extractedAge || '—'}
                  </p>
                </div>
              </div>
            )}

            {aiResult.issues.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-amber-200">Notes to improve</p>
                <ul className="space-y-1 text-xs text-[#c7badb] list-disc pl-4">
                  {aiResult.issues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              {aiResult.status !== 'verified' && (
                <button
                  type="button"
                  onClick={() => setAiResult(null)}
                  className="min-h-[46px] px-5 rounded-2xl text-sm font-medium text-white bg-white/10 hover:bg-white/16"
                >
                  Retake photos
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rose-violet-gradient flex-1 min-h-[46px] rounded-2xl text-sm font-semibold text-white hover:opacity-95 transition-opacity"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="overflow-y-auto p-5 sm:p-6 space-y-5">
            {existingRequest?.status === 'pending' && (
              <div className="rounded-2xl bg-amber-500/12 border border-amber-400/25 p-3.5 flex items-start gap-2.5 text-xs text-amber-100">
                <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold">Previous submission under review</p>
                  <p className="text-amber-100/80">
                    Selfie ({existingRequest.selfieFileName}) and Passport ({existingRequest.passportFileName})
                    {existingRequest.aiConfidence !== undefined
                      ? ` · Last AI check: ${existingRequest.aiConfidence}%`
                      : ''}
                    . Uploading again runs a fresh check.
                  </p>
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              {/* Live Selfie Upload */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-[#f5f2fa]">
                  1. Live selfie
                </span>
                <label className="relative block aspect-[4/5] rounded-2xl border border-dashed border-white/20 hover:border-rose-400/60 bg-white/4 overflow-hidden cursor-pointer transition-colors group">
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    disabled={isBusy}
                    className="sr-only"
                    onChange={(e) => validateAndSelect(e.target.files?.[0], 'selfie')}
                  />
                  {selfiePreview ? (
                    <>
                      <img
                        src={selfiePreview}
                        alt="Selected selfie preview"
                        className="w-full h-full object-cover object-top"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-3 flex items-center justify-between">
                        <span className="text-[11px] text-white truncate max-w-[140px]">
                          {selfieFile?.name}
                        </span>
                        <span className="text-[11px] font-medium text-rose-300 shrink-0">
                          Retake
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center gap-2.5">
                      <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-center text-rose-300">
                        <Camera className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-white">Take or upload selfie</p>
                        <p className="text-[11px] text-[#766d8c]">
                          Clear lighting, face centered, no sunglasses
                        </p>
                      </div>
                    </div>
                  )}
                </label>
              </div>

              {/* Passport Photo Upload */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#f5f2fa]">
                    2. Passport photo page
                  </span>
                  {passportPreview && (
                    <button
                      type="button"
                      onClick={() => setRevealPassport((v) => !v)}
                      className="text-[11px] text-[#a199b5] hover:text-white inline-flex items-center gap-1"
                    >
                      {revealPassport ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Hide</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Peek</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
                <label className="relative block aspect-[4/5] rounded-2xl border border-dashed border-white/20 hover:border-violet-400/60 bg-white/4 overflow-hidden cursor-pointer transition-colors">
                  <input
                    type="file"
                    accept="image/*"
                    disabled={isBusy}
                    className="sr-only"
                    onChange={(e) => validateAndSelect(e.target.files?.[0], 'passport')}
                  />
                  {passportPreview ? (
                    <>
                      <img
                        src={passportPreview}
                        alt="Selected passport preview"
                        className={`w-full h-full object-cover transition-all ${
                          revealPassport ? '' : 'blur-xl scale-105'
                        }`}
                      />
                      {!revealPassport && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 text-white gap-1.5 pointer-events-none">
                          <FileImage className="w-6 h-6 text-violet-300" />
                          <span className="text-xs font-medium">Preview hidden for privacy</span>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-3 flex items-center justify-between">
                        <span className="text-[11px] text-white truncate max-w-[140px]">
                          {passportFile?.name}
                        </span>
                        <span className="text-[11px] font-medium text-violet-300 shrink-0">
                          Replace
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center gap-2.5">
                      <div className="w-11 h-11 rounded-2xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center text-violet-300">
                        <Upload className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-white">Upload passport photo</p>
                        <p className="text-[11px] text-[#766d8c]">
                          JPG, PNG, or WebP up to 10 MB
                        </p>
                      </div>
                    </div>
                  )}
                </label>
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#a199b5]">
                Passport last 4 characters (optional reference)
              </span>
              <input
                type="text"
                value={passportLast4}
                disabled={isBusy}
                onChange={(e) =>
                  setPassportLast4(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase())
                }
                maxLength={4}
                placeholder="e.g. 842A"
                className="w-full sm:w-44 min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white tracking-widest uppercase tabular-nums focus:outline-none focus:border-emerald-400/60"
              />
            </label>

            <p className="text-xs text-[#a199b5] leading-relaxed bg-white/5 border border-white/10 rounded-2xl p-3.5">
              Privacy notice: Your passport and selfie photos are analyzed transiently in real time and are never saved in Firestore or public profiles. Only your verification check result and summary metadata are stored for review.
            </p>

            {error && (
              <p className="text-sm text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                disabled={isBusy}
                onClick={onClose}
                className="min-h-[46px] px-5 rounded-2xl text-sm font-medium text-[#a199b5] bg-white/5 hover:bg-white/10 hover:text-white disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy || !selfieFile || !passportFile}
                className="rose-violet-gradient flex-1 min-h-[46px] rounded-2xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity disabled:opacity-50"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{checking ? 'Checking passport & selfie…' : 'Saving result…'}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verify &amp; submit</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
