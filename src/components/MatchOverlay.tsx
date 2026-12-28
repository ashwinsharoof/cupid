import { MessageCircle, X } from 'lucide-react';
import type { DiscoveryProfile, PublicProfileDoc } from '../types';
import { AvatarPortrait } from './AvatarPortrait';

interface MatchOverlayProps {
  currentUser: PublicProfileDoc;
  partner: DiscoveryProfile;
  onStartChat: () => void;
  onKeepBrowsing: () => void;
}

export function MatchOverlay({
  currentUser,
  partner,
  onStartChat,
  onKeepBrowsing,
}: MatchOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-5"
      onClick={onKeepBrowsing}
    >
      <div
        className="glass-panel rounded-[32px] max-w-sm w-full p-7 text-center space-y-6 animate-match-pop relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onKeepBrowsing}
          aria-label="Close match modal"
          className="absolute top-4 right-4 min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[#a199b5] hover:bg-white/10 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center justify-center -space-x-5 pt-2">
          <div className="w-24 h-24 rounded-full p-1 rose-violet-gradient shadow-xl">
            <AvatarPortrait
              src={currentUser.photoUrl}
              alt={currentUser.displayName}
              initials={currentUser.displayName.slice(0, 2).toUpperCase()}
              fallbackGradient="linear-gradient(135deg, #f43f7a, #7e22ce)"
              className="w-full h-full rounded-full border-2 border-[#0e0b16]"
            />
          </div>
          <div className="w-24 h-24 rounded-full p-1 bg-gradient-to-tr from-violet-500 to-rose-400 shadow-xl">
            <AvatarPortrait
              src={partner.photoUrl}
              alt={partner.displayName}
              initials={partner.initials}
              fallbackGradient={partner.fallbackGradient}
              className="w-full h-full rounded-full border-2 border-[#0e0b16]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-medium text-rose-300 tracking-wide">
            Mutual connection
          </p>
          <h2 className="font-display text-3xl font-bold text-white">
            It’s a match!
          </h2>
          <p className="text-sm text-[#a199b5]">
            You and {partner.displayName} ({partner.city}) both liked each other. Say hello in any language.
          </p>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onStartChat}
            className="rose-violet-gradient w-full min-h-[48px] rounded-2xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Message {partner.displayName}</span>
          </button>
          <button
            type="button"
            onClick={onKeepBrowsing}
            className="w-full min-h-[44px] rounded-2xl text-sm font-medium text-[#a199b5] hover:text-white hover:bg-white/5 transition-colors"
          >
            Keep discovering
          </button>
        </div>
      </div>
    </div>
  );
}
