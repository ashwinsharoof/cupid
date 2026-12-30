import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Check,
  Clock,
  Eye,
  Heart,
  MapPin,
  Play,
  RotateCcw,
  Send,
  Square,
  Timer,
  Users,
  X,
} from 'lucide-react';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { playVoiceIntro, stopActiveVoiceIntro } from '../lib/voiceIntro';
import {
  SPEED_CHAT_RANGES_KM,
  STATUS_MOODS,
  type PrivateAccountDoc,
  type PublicProfileDoc,
  type SpeedChatMessageDoc,
  type SpeedChatRangeKm,
  type SpeedChatSessionDoc,
} from '../types';
import { AvatarPortrait } from './AvatarPortrait';

function roundApproxCoord(val: number): number {
  return Math.round(val * 100) / 100;
}

function calcDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthKm * c;
}

function formatApproxKm(km: number): string {
  if (km < 1) return '< 1 km away';
  return `~${km.toFixed(1)} km away`;
}

interface BlindChatViewProps {
  currentUserPublic: PublicProfileDoc;
  privateAccount: PrivateAccountDoc;
  onMutualSpeedMatch: (partner: {
    partnerId: string;
    partnerName: string;
    partnerCity: string;
    partnerCountry: string;
    partnerLanguage: string;
    partnerPhotoUrl: string;
  }) => Promise<void>;
  onNotifyToast: (message: string) => void;
}

const SESSION_SECONDS = 180;
const LOBBY_STALE_MS = 30 * 60 * 1000;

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

export function BlindChatView({
  currentUserPublic,
  privateAccount,
  onMutualSpeedMatch,
  onNotifyToast,
}: BlindChatViewProps) {
  const uid = currentUserPublic.userId;

  const [selectedMood, setSelectedMood] = useState<string>(STATUS_MOODS[0]);
  const [lobbyMoodFilter, setLobbyMoodFilter] = useState<string>('All');
  const [rangeKm, setRangeKm] = useState<SpeedChatRangeKm>(10);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [waitingRooms, setWaitingRooms] = useState<SpeedChatSessionDoc[]>([]);
  const [loadingLobby, setLoadingLobby] = useState(true);
  const [activeSession, setActiveSession] = useState<SpeedChatSessionDoc | null>(null);
  const [messages, setMessages] = useState<SpeedChatMessageDoc[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [playingId, setPlayingId] = useState<string | null>(null);
  const matchTriggeredRef = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const requestLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocError('Location is not supported in this browser.');
      return;
    }
    setLocLoading(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: roundApproxCoord(pos.coords.latitude),
          lng: roundApproxCoord(pos.coords.longitude),
        });
        setLocLoading(false);
      },
      (err) => {
        setLocLoading(false);
        setLocError(
          err.code === err.PERMISSION_DENIED
            ? 'Enable location permission to see speed chats within 5–20 km.'
            : 'Could not read your location. Try again.',
        );
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };

  useEffect(() => {
    requestLocation();
  }, []);

  // Listen to open waiting rooms in the lobby
  useEffect(() => {
    const q = query(
      collection(db, 'speed_chats'),
      where('status', '==', 'waiting'),
      limit(20),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: SpeedChatSessionDoc[] = [];
        const cutoff = Date.now() - LOBBY_STALE_MS;
        snap.forEach((d) => {
          const data = d.data() as SpeedChatSessionDoc;
          const updatedMs = getTimestampMs(data.updatedAt) || getTimestampMs(data.createdAt);
          if (data.hostUid !== uid && (!updatedMs || updatedMs >= cutoff)) {
            list.push(data);
          }
        });
        list.sort(
          (a, b) =>
            (getTimestampMs(b.updatedAt) || getTimestampMs(b.createdAt)) -
            (getTimestampMs(a.updatedAt) || getTimestampMs(a.createdAt)),
        );
        setWaitingRooms(list);
        setLoadingLobby(false);
      },
      (err) => {
        setLoadingLobby(false);
        handleFirestoreError(err, OperationType.LIST, 'speed_chats');
      },
    );
    return unsub;
  }, [uid]);

  // Listen to my current session (as host or guest)
  useEffect(() => {
    const q = query(
      collection(db, 'speed_chats'),
      where('participants', 'array-contains', uid),
      limit(10),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const mine: SpeedChatSessionDoc[] = [];
        snap.forEach((d) => {
          mine.push(d.data() as SpeedChatSessionDoc);
        });
        const priority: Record<SpeedChatSessionDoc['status'], number> = {
          active: 4,
          pending: 3,
          waiting: 2,
          ended: 1,
        };
        mine.sort((a, b) => {
          const diff = (priority[b.status] || 0) - (priority[a.status] || 0);
          if (diff !== 0) return diff;
          return getTimestampMs(b.updatedAt) - getTimestampMs(a.updatedAt);
        });
        setActiveSession(mine[0] || null);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'speed_chats');
      },
    );
    return unsub;
  }, [uid]);

  // Listen to live messages when session is active or ended
  useEffect(() => {
    if (!activeSession || (activeSession.status !== 'active' && activeSession.status !== 'ended')) {
      setMessages([]);
      return;
    }
    const q = query(
      collection(db, 'speed_chats', activeSession.sessionId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const next: SpeedChatMessageDoc[] = [];
        snap.forEach((d) => next.push({ id: d.id, ...(d.data() as SpeedChatMessageDoc) }));
        setMessages(next);
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `speed_chats/${activeSession.sessionId}/messages`,
        );
      },
    );
    return unsub;
  }, [activeSession?.sessionId, activeSession?.status]);

  // Tick timer every second while session is active
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeSession?.sessionId, activeSession?.status]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => () => stopActiveVoiceIntro(), []);

  // Mutual like -> automatically promote to a permanent real match once
  useEffect(() => {
    if (!activeSession) return;
    const bothLiked =
      activeSession.hostUid &&
      activeSession.guestUid &&
      activeSession.likedBy.includes(activeSession.hostUid) &&
      activeSession.likedBy.includes(activeSession.guestUid);

    if (bothLiked && matchTriggeredRef.current !== activeSession.sessionId) {
      matchTriggeredRef.current = activeSession.sessionId;
      const isHost = activeSession.hostUid === uid;
      void onMutualSpeedMatch({
        partnerId: isHost ? activeSession.guestUid : activeSession.hostUid,
        partnerName: isHost ? activeSession.guestName : activeSession.hostName,
        partnerCity: isHost ? activeSession.guestCity : activeSession.hostCity,
        partnerCountry: isHost ? activeSession.guestCountry : activeSession.hostCountry,
        partnerLanguage: isHost ? activeSession.guestLanguage : activeSession.hostLanguage,
        partnerPhotoUrl: isHost ? activeSession.guestPhotoUrl : activeSession.hostPhotoUrl,
      });
    }
  }, [activeSession, uid, onMutualSpeedMatch]);

  const maxAllowedKm = Math.min(rangeKm, 20);
  const filteredLobby = useMemo(() => {
    if (!userCoords) return [];
    const withinRange: Array<{ room: SpeedChatSessionDoc; distanceKm: number }> = [];
    for (const room of waitingRooms) {
      if (
        lobbyMoodFilter !== 'All' &&
        room.mood.toLowerCase() !== lobbyMoodFilter.toLowerCase()
      ) {
        continue;
      }
      if (
        typeof room.hostLat !== 'number' ||
        typeof room.hostLng !== 'number' ||
        !Number.isFinite(room.hostLat) ||
        !Number.isFinite(room.hostLng) ||
        (room.hostLat === 0 && room.hostLng === 0)
      ) {
        continue;
      }
      const distanceKm = calcDistanceKm(
        userCoords.lat,
        userCoords.lng,
        room.hostLat,
        room.hostLng,
      );
      if (distanceKm <= maxAllowedKm && distanceKm <= 20) {
        withinRange.push({ room, distanceKm });
      }
    }
    withinRange.sort((a, b) => a.distanceKm - b.distanceKm);
    return withinRange;
  }, [waitingRooms, lobbyMoodFilter, userCoords, maxAllowedKm]);

  const handleToggleVoice = (room: SpeedChatSessionDoc) => {
    if (playingId === room.sessionId) {
      stopActiveVoiceIntro();
      setPlayingId(null);
      return;
    }
    setPlayingId(room.sessionId);
    playVoiceIntro({
      audioData: room.hostVoiceIntroData || undefined,
      displayName: 'Mystery match',
      city: room.hostCountry || 'nearby',
      onEnd: () => setPlayingId(null),
      onError: () => setPlayingId(null),
    });
  };

  // Host creates a waiting room visible only to users within 5–20 km
  const handleHostStart = async () => {
    if (busy) return;
    if (!userCoords) {
      setError('Share your location first so only people within 20 km can join your speed chat.');
      requestLocation();
      return;
    }
    setBusy(true);
    setError(null);
    const sessionId = `${uid}_${Date.now()}`;
    const docData: SpeedChatSessionDoc = {
      sessionId,
      hostUid: uid,
      hostName: currentUserPublic.displayName.slice(0, 60),
      hostCity: currentUserPublic.city.slice(0, 60),
      hostCountry: currentUserPublic.country.slice(0, 60),
      hostPhotoUrl: (currentUserPublic.photoUrl || '').slice(0, 200000),
      hostLanguage: (privateAccount.preferredLanguage || currentUserPublic.language || 'English').slice(0, 32),
      hostInterests: (currentUserPublic.interests || []).slice(0, 8),
      hostVoiceIntroData: (currentUserPublic.voiceIntroData || '').slice(0, 160000),
      hostVoiceIntroDuration: Math.min(30, Math.max(0, Math.round(currentUserPublic.voiceIntroDuration || 0))),
      hostLat: roundApproxCoord(userCoords.lat),
      hostLng: roundApproxCoord(userCoords.lng),
      mood: selectedMood.slice(0, 24),
      status: 'waiting',
      guestUid: '',
      guestName: '',
      guestCity: '',
      guestCountry: '',
      guestPhotoUrl: '',
      guestLanguage: '',
      guestInterests: [],
      participants: [uid],
      revealedBy: [],
      likedBy: [],
      endsAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'speed_chats', sessionId), docData);
      onNotifyToast('Your speed chat room is live — waiting for someone to join');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start speed chat.');
      handleFirestoreError(err, OperationType.CREATE, `speed_chats/${sessionId}`);
    } finally {
      setBusy(false);
    }
  };

  // Guest taps Join on a waiting room -> sends pending request for host to accept
  const handleJoinRoom = async (room: SpeedChatSessionDoc) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const ref = doc(db, 'speed_chats', room.sessionId);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          throw new Error('This speed chat room is no longer available.');
        }
        const serverRoom = snap.data() as SpeedChatSessionDoc;
        if (serverRoom.status !== 'waiting') {
          throw new Error('Someone already requested to join this room.');
        }
        tx.update(ref, {
          status: 'pending',
          guestUid: uid,
          guestName: currentUserPublic.displayName.slice(0, 60),
          guestCity: currentUserPublic.city.slice(0, 60),
          guestCountry: currentUserPublic.country.slice(0, 60),
          guestPhotoUrl: (currentUserPublic.photoUrl || '').slice(0, 200000),
          guestLanguage: (privateAccount.preferredLanguage || currentUserPublic.language || 'English').slice(0, 32),
          guestInterests: (currentUserPublic.interests || []).slice(0, 8),
          participants: [serverRoom.hostUid, uid],
          updatedAt: serverTimestamp(),
        });
      });
      onNotifyToast('Join request sent — waiting for them to accept');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join speed chat.');
    } finally {
      setBusy(false);
    }
  };

  // Host accepts pending guest -> starts 3-minute timer
  const handleAcceptJoin = async () => {
    if (!activeSession || busy) return;
    setBusy(true);
    setError(null);
    try {
      const endsAt = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
      await updateDoc(doc(db, 'speed_chats', activeSession.sessionId), {
        status: 'active',
        endsAt,
        updatedAt: serverTimestamp(),
      });
      onNotifyToast('Speed chat started! You have 3 minutes.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not accept request.');
      handleFirestoreError(err, OperationType.UPDATE, `speed_chats/${activeSession.sessionId}`);
    } finally {
      setBusy(false);
    }
  };

  // Host declines OR guest cancels pending request -> room returns to open lobby
  const handleDeclineOrCancelPending = async () => {
    if (!activeSession || busy) return;
    setBusy(true);
    setError(null);
    try {
      await updateDoc(doc(db, 'speed_chats', activeSession.sessionId), {
        status: 'waiting',
        guestUid: '',
        guestName: '',
        guestCity: '',
        guestCountry: '',
        guestPhotoUrl: '',
        guestLanguage: '',
        guestInterests: [],
        participants: [activeSession.hostUid],
        updatedAt: serverTimestamp(),
      });
      onNotifyToast(
        activeSession.hostUid === uid
          ? 'Request declined — your room is open again'
          : 'Join request canceled',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update room.');
      handleFirestoreError(err, OperationType.UPDATE, `speed_chats/${activeSession.sessionId}`);
    } finally {
      setBusy(false);
    }
  };

  // Host cancels waiting room OR participant leaves ended room
  const handleLeaveOrCloseRoom = async () => {
    if (!activeSession || busy) return;
    setBusy(true);
    setError(null);
    const ref = doc(db, 'speed_chats', activeSession.sessionId);
    try {
      if (activeSession.status === 'active') {
        await updateDoc(ref, {
          status: 'ended',
          updatedAt: serverTimestamp(),
        });
      } else {
        await deleteDoc(ref);
      }
      setActiveSession(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not close session.');
      handleFirestoreError(err, OperationType.DELETE, `speed_chats/${activeSession.sessionId}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || activeSession.status !== 'active' || !draft.trim() || sending) return;
    const text = draft.trim().slice(0, 500);
    setDraft('');
    setSending(true);
    setError(null);
    try {
      await addDoc(collection(db, 'speed_chats', activeSession.sessionId, 'messages'), {
        authorUid: uid,
        text,
        language: (privateAccount.preferredLanguage || 'English').slice(0, 32),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message.');
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `speed_chats/${activeSession.sessionId}/messages`,
      );
    } finally {
      setSending(false);
    }
  };

  const handleRevealMine = async () => {
    if (!activeSession || busy || activeSession.revealedBy.includes(uid)) return;
    setBusy(true);
    setError(null);
    try {
      const nextRevealed = Array.from(new Set([...activeSession.revealedBy, uid])).slice(0, 2);
      await updateDoc(doc(db, 'speed_chats', activeSession.sessionId), {
        revealedBy: nextRevealed,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reveal right now.');
      handleFirestoreError(err, OperationType.UPDATE, `speed_chats/${activeSession.sessionId}`);
    } finally {
      setBusy(false);
    }
  };

  const handleLikePartner = async () => {
    if (!activeSession || busy || activeSession.likedBy.includes(uid)) return;
    setBusy(true);
    setError(null);
    try {
      const nextLiked = Array.from(new Set([...activeSession.likedBy, uid])).slice(0, 2);
      await updateDoc(doc(db, 'speed_chats', activeSession.sessionId), {
        likedBy: nextLiked,
        status: nextLiked.length === 2 ? 'ended' : activeSession.status,
        updatedAt: serverTimestamp(),
      });
      onNotifyToast(
        nextLiked.length === 2
          ? "It's a match! Opening your chat…"
          : 'You liked them — waiting to see if they like back',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send like.');
      handleFirestoreError(err, OperationType.UPDATE, `speed_chats/${activeSession.sessionId}`);
    } finally {
      setBusy(false);
    }
  };

  // --- VIEW: Host waiting in lobby ---
  if (activeSession && activeSession.status === 'waiting' && activeSession.hostUid === uid) {
    return (
      <div className="max-w-xl mx-auto py-8 space-y-5">
        <div className="glass-panel rounded-3xl p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-full rose-violet-gradient mx-auto flex items-center justify-center text-white shadow-xl shadow-fuchsia-950/40">
            <Users className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-bold text-white">
              Your {activeSession.mood} room is live
            </h2>
            <p className="text-sm text-[#a199b5] leading-relaxed">
              Other people in the Speed tab can see your blurred card and tap Join. You will get to accept or decline before the 3-minute chat starts.
            </p>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 text-xs text-[#d8d1e6] space-y-1">
            <p>
              Mood: <span className="font-semibold text-white">{activeSession.mood}</span> · Language:{' '}
              <span className="font-semibold text-white">{activeSession.hostLanguage}</span>
            </p>
            <p className="text-[#a199b5]">
              Your photo stays blurred until both of you reveal or time runs out.
            </p>
          </div>

          {error && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleLeaveOrCloseRoom}
            className="min-h-[44px] px-5 rounded-xl bg-white/8 hover:bg-rose-500/20 border border-white/12 text-xs font-medium text-white inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
            <span>Close room</span>
          </button>
        </div>
      </div>
    );
  }

  // --- VIEW: Pending handshake (Host accepts/declines OR Guest waits) ---
  if (activeSession && activeSession.status === 'pending') {
    const isHost = activeSession.hostUid === uid;
    return (
      <div className="max-w-xl mx-auto py-8 space-y-5">
        <div className="glass-panel rounded-3xl p-7 text-center space-y-5">
          <div className="relative w-20 h-20 rounded-full overflow-hidden mx-auto border border-fuchsia-400/45">
            <AvatarPortrait
              src={isHost ? activeSession.guestPhotoUrl : activeSession.hostPhotoUrl}
              alt="Mystery speed chat match"
              initials="?"
              fallbackGradient="linear-gradient(135deg, #f52095, #7e22ce)"
              className="w-full h-full blur-xl scale-125"
              showMonogramSize="sm"
            />
          </div>

          {isHost ? (
            <>
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-bold text-white">
                  Someone wants to join your {activeSession.mood} chat
                </h2>
                <p className="text-sm text-[#a199b5]">
                  {[
                    activeSession.guestCountry || 'Global',
                    activeSession.guestLanguage,
                    activeSession.guestInterests.slice(0, 3).join(' · '),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              {error && (
                <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                  {error}
                </p>
              )}
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDeclineOrCancelPending}
                  className="flex-1 min-h-[46px] rounded-2xl bg-white/8 hover:bg-white/14 text-sm font-medium text-[#e6e0f0] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAcceptJoin}
                  className="flex-1 rose-violet-gradient min-h-[46px] rounded-2xl text-sm font-semibold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>Accept &amp; start</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-bold text-white">
                  Waiting for them to accept
                </h2>
                <p className="text-sm text-[#a199b5]">
                  You requested to join a {activeSession.mood.toLowerCase()} speed chat. The 3-minute timer starts as soon as they accept.
                </p>
              </div>
              {error && (
                <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                  {error}
                </p>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleDeclineOrCancelPending}
                className="min-h-[44px] px-5 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-medium text-white inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
                <span>Cancel request</span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  // --- VIEW: Active or Ended real-time 2-user Blind Chat ---
  if (activeSession && (activeSession.status === 'active' || activeSession.status === 'ended')) {
    const isHost = activeSession.hostUid === uid;
    const partnerUid = isHost ? activeSession.guestUid : activeSession.hostUid;
    const partnerName = isHost ? activeSession.guestName : activeSession.hostName;
    const partnerCity = isHost ? activeSession.guestCity : activeSession.hostCity;
    const partnerCountry = isHost ? activeSession.guestCountry : activeSession.hostCountry;
    const partnerPhotoUrl = isHost ? activeSession.guestPhotoUrl : activeSession.hostPhotoUrl;
    const partnerInterests = isHost ? activeSession.guestInterests : activeSession.hostInterests;

    const endMs = activeSession.endsAt ? new Date(activeSession.endsAt).getTime() : 0;
    const remainingSec =
      activeSession.status === 'ended'
        ? 0
        : endMs
          ? Math.max(0, Math.floor((endMs - nowMs) / 1000))
          : SESSION_SECONDS;
    const mins = Math.floor(remainingSec / 60);
    const secs = remainingSec % 60;

    const iRevealed = activeSession.revealedBy.includes(uid);
    const mutualReveal =
      activeSession.revealedBy.includes(uid) && activeSession.revealedBy.includes(partnerUid);
    const revealed = mutualReveal || remainingSec === 0 || activeSession.status === 'ended';

    const iLiked = activeSession.likedBy.includes(uid);
    const bothLiked =
      activeSession.likedBy.includes(uid) && activeSession.likedBy.includes(partnerUid);
    const myMsgCount = messages.filter((m) => m.authorUid === uid).length;

    return (
      <div className="max-w-2xl mx-auto glass-panel rounded-3xl overflow-hidden flex flex-col h-[calc(100svh-180px)] min-h-[500px] max-h-[720px]">
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-12 h-12 rounded-full overflow-hidden border border-white/15 shrink-0">
              <AvatarPortrait
                src={partnerPhotoUrl}
                alt={revealed ? partnerName : 'Hidden speed match'}
                initials={revealed ? partnerName.slice(0, 2).toUpperCase() : '?'}
                fallbackGradient="linear-gradient(135deg, #f52095, #7e22ce)"
                className={`w-full h-full transition-all duration-500 ${
                  revealed ? 'blur-0 scale-100' : 'blur-xl scale-125'
                }`}
                showMonogramSize="sm"
              />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-white truncate">
                {revealed ? partnerName : 'Mystery match'}
              </p>
              <p className="text-xs text-[#a199b5] truncate">
                {revealed
                  ? `${partnerCity}, ${partnerCountry}`
                  : `${activeSession.mood} · ${partnerInterests.slice(0, 2).join(' · ') || partnerCountry}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="min-h-[38px] px-3 rounded-xl bg-white/6 border border-white/10 text-xs font-semibold text-white tabular-nums inline-flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5 text-fuchsia-300" />
              <span>
                {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
              </span>
            </span>
            <button
              type="button"
              onClick={handleLeaveOrCloseRoom}
              aria-label="Leave speed chat"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-white/6 hover:bg-rose-500/20 text-[#a199b5] hover:text-rose-200 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 ? (
            <div className="text-center py-8 space-y-1.5">
              <p className="text-sm font-medium text-white">You are connected live</p>
              <p className="text-xs text-[#a199b5]">
                Say hello! Photos stay blurred until both tap Reveal or the 3-minute timer ends.
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isMe = msg.authorUid === uid;
              return (
                <div
                  key={msg.id || idx}
                  className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      isMe
                        ? 'rose-violet-gradient text-white rounded-br-md'
                        : 'bg-white/8 border border-white/10 text-[#f5f2fa] rounded-bl-md'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <p className="mx-4 mb-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        {/* Reveal & Match Actions OR Live Composer */}
        {revealed ? (
          <div className="p-4 border-t border-white/10 bg-[#12071d]/95 space-y-3">
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-white truncate">
                {bothLiked
                  ? `You matched with ${partnerName}!`
                  : `You met ${partnerName} from ${partnerCity}`}
              </p>
              <p className="text-xs text-[#a199b5]">
                {bothLiked
                  ? 'Moving you to your translated chat thread.'
                  : iLiked
                    ? 'Waiting for them to like back to keep chatting.'
                    : 'Tap Like & keep chatting to move this conversation into your Matches.'}
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={handleLeaveOrCloseRoom}
                className="min-h-[46px] px-4 rounded-2xl bg-white/8 hover:bg-white/14 text-xs font-medium text-white inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Back to lobby</span>
              </button>
              <button
                type="button"
                disabled={busy || iLiked}
                onClick={handleLikePartner}
                className="rose-violet-gradient flex-1 min-h-[46px] rounded-2xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60"
              >
                <Heart className="w-4 h-4 fill-white" />
                <span>
                  {bothLiked
                    ? 'Matched!'
                    : iLiked
                      ? 'Liked — waiting…'
                      : 'Like & keep chatting'}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-3.5 border-t border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#a199b5]">
                {iRevealed
                  ? 'Waiting for them to reveal too…'
                  : myMsgCount >= 2
                    ? 'Both ready? Tap to reveal'
                    : `Send ${2 - myMsgCount} more ${2 - myMsgCount === 1 ? 'reply' : 'replies'} to unlock early reveal`}
              </span>
              <button
                type="button"
                disabled={busy || iRevealed || myMsgCount < 2}
                onClick={handleRevealMine}
                className="text-xs font-semibold text-fuchsia-300 hover:text-fuchsia-200 inline-flex items-center gap-1 disabled:opacity-40 whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{iRevealed ? 'Reveal sent' : 'Reveal photo'}</span>
              </button>
            </div>
            <form onSubmit={handleSendMessage} className="flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={500}
                placeholder="Say something real…"
                className="flex-1 min-h-[44px] rounded-xl bg-white/6 border border-white/10 px-4 text-sm text-white focus:outline-none focus:border-fuchsia-400/70"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="Send speed chat message"
                className="rose-violet-gradient min-h-[44px] min-w-[44px] px-4 rounded-xl text-white flex items-center justify-center disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  // --- VIEW: Lobby (Available waiting profiles ABOVE + Start your own room BELOW) ---
  return (
    <div className="max-w-3xl mx-auto space-y-6 py-2">
      <div className="space-y-1.5">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Blind Speed Chat
        </h2>
        <p className="text-sm text-[#a199b5] leading-relaxed">
          Join someone nearby within 5–20 km or open a room for your mood. Photos stay blurred until you both reveal.
        </p>
      </div>

      {error && (
        <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
          {error}
        </p>
      )}

      {/* Available Now Lobby */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-fuchsia-300" />
            <h3 className="font-display text-base font-bold text-white tabular-nums">
              Nearby speed chats ({filteredLobby.length})
            </h3>
          </div>
          <span className="text-[11px] text-[#a199b5] inline-flex items-center gap-1 tabular-nums">
            <Clock className="w-3.5 h-3.5" />
            <span>Within {maxAllowedKm} km · Max 20 km</span>
          </span>
        </div>

        {/* Strict Distance Range Filter (5 / 10 / 15 / 20 km max) */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#a199b5] inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-rose-400" />
            <span>Range</span>
          </span>
          {SPEED_CHAT_RANGES_KM.map((km) => {
            const active = rangeKm === km;
            return (
              <button
                key={km}
                type="button"
                onClick={() => setRangeKm(km)}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold tabular-nums border transition-colors ${
                  active
                    ? 'rose-violet-gradient border-transparent text-white shadow-md shadow-fuchsia-950/40'
                    : 'bg-white/5 border-white/10 text-[#b5a7c8] hover:text-white'
                }`}
              >
                {km} km
              </button>
            );
          })}
        </div>

        {/* Lobby Mood Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {['All', ...STATUS_MOODS].map((mood) => {
            const active = lobbyMoodFilter === mood;
            return (
              <button
                key={mood}
                type="button"
                onClick={() => setLobbyMoodFilter(mood)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'bg-fuchsia-500/20 border-fuchsia-400/45 text-white'
                    : 'bg-white/5 border-white/10 text-[#b5a7c8] hover:text-white'
                }`}
              >
                {mood}
              </button>
            );
          })}
        </div>

        {!userCoords ? (
          <div className="glass-panel rounded-3xl p-6 text-center space-y-3">
            <MapPin className="w-6 h-6 text-rose-400 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">
                {locLoading ? 'Finding your approximate area…' : 'Enable location for nearby speed chat'}
              </p>
              <p className="text-xs text-[#a199b5] max-w-sm mx-auto leading-relaxed">
                {locError ||
                  'Speed chat only shows people within 5 to 20 km. Coordinates are rounded so your exact location stays private.'}
              </p>
            </div>
            {!locLoading && (
              <button
                type="button"
                onClick={requestLocation}
                className="rose-violet-gradient min-h-[42px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Share approximate location</span>
              </button>
            )}
          </div>
        ) : loadingLobby ? (
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="h-24 rounded-2xl bg-white/5 animate-pulse" />
            <div className="h-24 rounded-2xl bg-white/5 animate-pulse" />
          </div>
        ) : filteredLobby.length === 0 ? (
          <div className="glass-panel rounded-3xl p-6 text-center space-y-1.5">
            <p className="text-sm font-medium text-white tabular-nums">
              {lobbyMoodFilter === 'All'
                ? `No speed chats within ${maxAllowedKm} km right now`
                : `No ${lobbyMoodFilter} speed chats within ${maxAllowedKm} km`}
            </p>
            <p className="text-xs text-[#a199b5]">
              {maxAllowedKm < 20
                ? 'Try widening your range up to 20 km, or start your own room below.'
                : 'Start a speed chat room below so people within 20 km can see you and request to join.'}
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {filteredLobby.map(({ room, distanceKm }) => {
              const isPlaying = playingId === room.sessionId;
              return (
                <div
                  key={room.sessionId}
                  className="glass-panel rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative w-12 h-12 rounded-full overflow-hidden border border-fuchsia-400/35 shrink-0">
                      <AvatarPortrait
                        src={room.hostPhotoUrl}
                        alt="Mystery speed chat host"
                        initials="?"
                        fallbackGradient="linear-gradient(135deg, #f52095, #7e22ce)"
                        className="w-full h-full blur-lg scale-125"
                        showMonogramSize="sm"
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-white truncate">
                        {room.mood} · Mystery match
                      </p>
                      <p className="text-[11px] text-[#b5a7c8] truncate tabular-nums">
                        {formatApproxKm(distanceKm)} · {room.hostLanguage}
                      </p>
                      {room.hostInterests.length > 0 && (
                        <p className="text-[10px] text-[#8d82a3] truncate">
                          {room.hostInterests.slice(0, 3).join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {room.hostVoiceIntroData && (
                      <button
                        type="button"
                        onClick={() => handleToggleVoice(room)}
                        aria-label={isPlaying ? 'Stop voice hint' : 'Play voice hint'}
                        className="min-h-[40px] min-w-[40px] rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 flex items-center justify-center text-white"
                      >
                        {isPlaying ? (
                          <Square className="w-3.5 h-3.5 fill-white" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleJoinRoom(room)}
                      className="rose-violet-gradient min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-white hover:opacity-95 transition-opacity disabled:opacity-50"
                    >
                      Join
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Host Your Own Speed Chat */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-white">
            Start your own speed chat room
          </h3>
          <p className="text-xs text-[#a199b5]">
            Only people within 5–20 km will see your room in the lobby. When someone taps Join, you accept or decline before the 3-minute chat starts.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STATUS_MOODS.map((mood) => {
            const active = selectedMood === mood;
            return (
              <button
                key={mood}
                type="button"
                onClick={() => setSelectedMood(mood)}
                className={`min-h-[44px] px-3 rounded-2xl text-xs font-medium border transition-colors ${
                  active
                    ? 'rose-violet-gradient border-transparent text-white shadow-md shadow-fuchsia-950/40'
                    : 'bg-white/5 border-white/10 text-[#b5a7c8] hover:text-white'
                }`}
              >
                {mood}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleHostStart}
          className="rose-violet-gradient w-full min-h-[48px] rounded-2xl text-sm font-semibold text-white hover:opacity-95 transition-opacity disabled:opacity-50"
        >
          {busy ? 'Opening room…' : `Start ${selectedMood.toLowerCase()} speed chat`}
        </button>
      </section>
    </div>
  );
}
