import { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  FileImage,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { VerificationRequestDoc } from '../types';

export interface VerificationSubmission {
  selfieFileName: string;
  passportFileName: string;
  passportLast4: string;
}

interface VerificationModalProps {
  existingRequest: VerificationRequestDoc | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (submission: VerificationSubmission) => void;
}

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export function VerificationModal({
  existingRequest,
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selfieFile || !passportFile) {
      setError('Please upload both a live selfie and your passport photo page.');
      return;
    }
    const cleanLast4 = passportLast4.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase();
    setError(null);
    onSubmit({
      selfieFileName: selfieFile.name.slice(0, 120),
      passportFileName: passportFile.name.slice(0, 120),
      passportLast4: cleanLast4,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="glass-panel rounded-t-3xl sm:rounded-3xl w-full max-w-xl max-h-[92vh] flex flex-col animate-sheet-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 sm:p-6 border-b border-white/10 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>Identity verification</span>
            </div>
            <h2 className="font-display text-xl font-bold text-[#f5f2fa]">
              Verify with selfie &amp; passport
            </h2>
            <p className="text-xs text-[#a199b5] leading-relaxed">
              Verified profiles earn the emerald shield badge and rank higher on Discover and Radar.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification modal"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a199b5] hover:bg-white/10 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 sm:p-6 space-y-5">
          {existingRequest?.status === 'pending' && (
            <div className="rounded-2xl bg-amber-500/12 border border-amber-400/25 p-3.5 flex items-start gap-2.5 text-xs text-amber-100">
              <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold">Previous submission under review</p>
                <p className="text-amber-100/80">
                  Selfie ({existingRequest.selfieFileName}) and Passport ({existingRequest.passportFileName}). Uploading again replaces your pending submission.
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
              onChange={(e) =>
                setPassportLast4(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase())
              }
              maxLength={4}
              placeholder="e.g. 842A"
              className="w-full sm:w-44 min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-3.5 text-sm text-white tracking-widest uppercase tabular-nums focus:outline-none focus:border-emerald-400/60"
            />
          </label>

          <p className="text-xs text-[#a199b5] leading-relaxed bg-white/5 border border-white/10 rounded-2xl p-3.5">
            Privacy notice: Your passport and selfie photos are previewed locally in your browser and never stored in public profile records or Firestore documents. Only your private verification status and submission metadata are saved to your owner-only account record for review.
          </p>

          {error && (
            <p className="text-sm text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-5 rounded-2xl text-sm font-medium text-[#a199b5] bg-white/5 hover:bg-white/10 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selfieFile || !passportFile}
              className="rose-violet-gradient flex-1 min-h-[46px] rounded-2xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{submitting ? 'Submitting…' : 'Submit for verification'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
