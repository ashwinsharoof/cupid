import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Compass,
  Crown,
  Heart,
  MessageCircle,
  User as UserIcon,
  Zap,
} from 'lucide-react';
import { AuthLanding } from './components/AuthLanding';
import { AvatarPortrait } from './components/AvatarPortrait';
import { ChatView } from './components/ChatView';
import { CheckoutModal, type PaymentConfirmation } from './components/CheckoutModal';
import { DiscoverView } from './components/DiscoverView';
import { EditProfileModal, type EditProfilePayload } from './components/EditProfileModal';
import { LikesView } from './components/LikesView';
import { MatchOverlay } from './components/MatchOverlay';
import { OnboardingModal, type OnboardingPayload } from './components/OnboardingModal';
import { ProfileView } from './components/ProfileView';
import { RadarMapView } from './components/RadarMapView';
import { StatusComposerModal } from './components/StatusComposerModal';
import { StoreView } from './components/StoreView';
import {
  VerificationModal,
  type VerificationSubmission,
} from './components/VerificationModal';
import {
  ADDON_PRODUCTS,
  CURATED_PROFILES,
  FLAGSHIP_PLANS,
  WEEKLY_GOLD_OFFERS,
  computePrice,
  formatInr,
} from './data/catalog';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from './firebase';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { sendAppNotification } from './lib/notifications';
import {
  LIMITS,
  matchesInterestedIn,
  type AppView,
  type ChatMessageDoc,
  type DailyStatusDoc,
  type DiscoveryProfile,
  type MatchDoc,
  type PrivateAccountDoc,
  type PublicProfileDoc,
  type PurchaseDoc,
  type StoreProduct,
  type VerificationRequestDoc,
} from './types';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [publicProfile, setPublicProfile] = useState<PublicProfileDoc | null>(null);
  const [privateAccount, setPrivateAccount] = useState<PrivateAccountDoc | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [onboardingSubmitting, setOnboardingSubmitting] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<AppView>('discover');
  const [communityProfiles, setCommunityProfiles] = useState<DiscoveryProfile[]>([]);
  const [statuses, setStatuses] = useState<DailyStatusDoc[]>([]);
  const [swipedIds, setSwipedIds] = useState<Record<string, 'like' | 'pass' | 'superlike'>>({});
  const [revealedIds, setRevealedIds] = useState<string[]>([]);
  const [matches, setMatches] = useState<MatchDoc[]>([]);
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageDoc[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [purchases, setPurchases] = useState<PurchaseDoc[]>([]);

  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editProfileSaving, setEditProfileSaving] = useState(false);
  const [editProfileError, setEditProfileError] = useState<string | null>(null);
  const [verificationOpen, setVerificationOpen] = useState(false);
  const [verificationSubmitting, setVerificationSubmitting] = useState(false);
  const [verificationRequest, setVerificationRequest] =
    useState<VerificationRequestDoc | null>(null);
  const [selectedWeeklyId, setSelectedWeeklyId] = useState<string>(WEEKLY_GOLD_OFFERS[0].id);
  const [checkoutProduct, setCheckoutProduct] = useState<StoreProduct | null>(null);
  const [checkoutProcessing, setCheckoutProcessing] = useState(false);
  const [matchBanner, setMatchBanner] = useState<{ partner: DiscoveryProfile; matchId: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const isOnline = useOnlineStatus();
  const inFlightLikesRef = useRef<Set<string>>(new Set());
  const inFlightRevealsRef = useRef<Set<string>>(new Set());
  const boostInFlightRef = useRef(false);
  const matchesHydratedRef = useRef(false);
  const prevMatchMessagesRef = useRef<Record<string, string>>({});
  const activeViewRef = useRef<AppView>('discover');
  const activeMatchIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeViewRef.current = activeView;
  }, [activeView]);

  useEffect(() => {
    activeMatchIdRef.current = activeMatchId;
  }, [activeMatchId]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3200);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setPublicProfile(null);
        setPrivateAccount(null);
        setNeedsOnboarding(false);
        setMatches([]);
        setMessages([]);
        setSwipedIds({});
        setRevealedIds([]);
        setPurchases([]);
        setStatuses([]);
        setCommunityProfiles([]);
        setVerificationRequest(null);
        matchesHydratedRef.current = false;
        prevMatchMessagesRef.current = {};
      }
    });
    return unsub;
  }, []);

  // Load user's profile & private state
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    let cancelled = false;

    async function hydrate() {
      setProfileLoading(true);
      try {
        const [pubSnap, privSnap] = await Promise.all([
          getDoc(doc(db, 'users_public', uid)),
          getDoc(doc(db, 'users_private', uid)),
        ]);

        if (cancelled) return;

        if (pubSnap.exists() && privSnap.exists()) {
          setPublicProfile(pubSnap.data() as PublicProfileDoc);
          setPrivateAccount(privSnap.data() as PrivateAccountDoc);
          setNeedsOnboarding(false);

          // Load one-time collections
          const [
            swipesSnap,
            revealsSnap,
            statusesSnap,
            communitySnap,
            purchasesSnap,
            verificationSnap,
          ] = await Promise.all([
            getDocs(query(collection(db, 'swipes'), where('fromUid', '==', uid), limit(100))),
            getDocs(query(collection(db, 'revealed_likes'), where('ownerUid', '==', uid), limit(50))),
            getDocs(query(collection(db, 'daily_statuses'), where('isActive', '==', true), limit(25))),
            getDocs(query(collection(db, 'users_public'), where('isPublic', '==', true), limit(20))),
            getDocs(query(collection(db, 'purchases'), where('userId', '==', uid), limit(50))),
            getDoc(doc(db, 'verification_requests', uid)),
          ]);

          if (cancelled) return;

          if (verificationSnap.exists()) {
            setVerificationRequest(verificationSnap.data() as VerificationRequestDoc);
          } else {
            setVerificationRequest(null);
          }

          const swipeMap: Record<string, 'like' | 'pass' | 'superlike'> = {};
          swipesSnap.forEach((d) => {
            const data = d.data() as { toUid: string; action: 'like' | 'pass' | 'superlike' };
            swipeMap[data.toUid] = data.action;
          });
          setSwipedIds(swipeMap);

          const revList: string[] = [];
          revealsSnap.forEach((d) => {
            const data = d.data() as { targetProfileId: string };
            revList.push(data.targetProfileId);
          });
          setRevealedIds(revList);

          const stList: DailyStatusDoc[] = [];
          statusesSnap.forEach((d) => stList.push(d.data() as DailyStatusDoc));
          setStatuses(stList);

          const realUsers: DiscoveryProfile[] = [];
          communitySnap.forEach((d) => {
            const data = d.data() as PublicProfileDoc;
            if (data.userId === uid) return;
            realUsers.push({
              id: data.userId,
              displayName: data.displayName,
              age: data.age,
              city: data.city,
              country: data.country,
              continent: data.continent,
              distanceKm: 6.5,
              bio: data.bio || 'New on Cupid — say hello!',
              intention: data.intention,
              language: data.language,
              verified: data.verified,
              photoUrl: data.photoUrl,
              fallbackGradient: 'linear-gradient(145deg, #4b1d3d 0%, #1d1532 100%)',
              initials: data.displayName.slice(0, 2).toUpperCase(),
              interests: data.interests || [],
              dailyStatus: data.dailyStatus,
              dailyStatusMood: data.dailyStatusMood,
              gender: data.gender,
              occupation: data.occupation,
              education: data.education,
              religion: data.religion,
              heightCm: data.heightCm,
              smoking: data.smoking,
              drinking: data.drinking,
              pets: data.pets,
              kids: data.kids,
              zodiac: data.zodiac,
              spokenLanguages: data.spokenLanguages,
              motherTongue: data.motherTongue,
              promptQuestion: data.promptQuestion,
              promptAnswer: data.promptAnswer,
              radarAngle: Math.abs(data.displayName.charCodeAt(0) * 19) % 360,
              radarRadius: 0.38,
              isRealUser: true,
              reciprocalLike: false,
            });
          });
          setCommunityProfiles(realUsers);

          const pList: PurchaseDoc[] = [];
          purchasesSnap.forEach((d) => {
            pList.push({ id: d.id, ...(d.data() as PurchaseDoc) });
          });
          setPurchases(pList);
        } else {
          setNeedsOnboarding(true);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users_public/${uid}`);
      } finally {
        if (!cancelled) setProfileLoading(false);
      }
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Live matches listener
  const uid = user?.uid;
  const hasPrivateAccount = Boolean(privateAccount);
  useEffect(() => {
    if (!authReady || !uid || !hasPrivateAccount) return;
    const path = 'matches';
    const q = query(
      collection(db, path),
      where('participants', 'array-contains', uid),
      limit(50),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const next: MatchDoc[] = [];
        snap.forEach((d) => next.push(d.data() as MatchDoc));
        if (matchesHydratedRef.current) {
          for (const m of next) {
            const prevMsg = prevMatchMessagesRef.current[m.matchId];
            const isNewMsg =
              prevMsg !== undefined && Boolean(m.lastMessage) && m.lastMessage !== prevMsg;
            const isDifferentThread =
              document.hidden ||
              activeViewRef.current !== 'chat' ||
              activeMatchIdRef.current !== m.matchId;
            if (isNewMsg && isDifferentThread) {
              void sendAppNotification({
                title: `New message from ${m.partnerName}`,
                body: m.lastMessage,
                tag: `cupid-msg-${m.matchId}`,
                category: 'messages',
              });
            }
          }
        }
        const nextMap: Record<string, string> = {};
        for (const m of next) {
          nextMap[m.matchId] = m.lastMessage || '';
        }
        prevMatchMessagesRef.current = nextMap;
        matchesHydratedRef.current = true;
        setMatches(next);
        setActiveMatchId((curr) => (curr && next.some((m) => m.matchId === curr) ? curr : next[0]?.matchId || null));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path),
    );
    return unsub;
  }, [authReady, uid, hasPrivateAccount]);

  // Live messages listener for selected match
  useEffect(() => {
    if (!authReady || !uid || !activeMatchId) {
      setMessages([]);
      return;
    }
    setLoadingMessages(true);
    const path = `matches/${activeMatchId}/messages`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const next: ChatMessageDoc[] = [];
        snap.forEach((d) => {
          next.push({ id: d.id, ...(d.data() as ChatMessageDoc) });
        });
        setMessages(next);
        setLoadingMessages(false);
      },
      (err) => {
        setLoadingMessages(false);
        handleFirestoreError(err, OperationType.LIST, path);
      },
    );
    return unsub;
  }, [authReady, uid, activeMatchId]);

  const allProfiles = useMemo(
    () => [...communityProfiles, ...CURATED_PROFILES],
    [communityProfiles],
  );

  const userPreference = publicProfile?.interestedIn || 'Everyone';
  const preferredProfiles = useMemo(
    () => allProfiles.filter((p) => matchesInterestedIn(p.gender, userPreference)),
    [allProfiles, userPreference],
  );

  const allStoreProducts = useMemo(
    () => [...WEEKLY_GOLD_OFFERS, ...FLAGSHIP_PLANS, ...ADDON_PRODUCTS],
    [],
  );

  const handleOpenStore = useCallback(
    (focusProductId?: string) => {
      if (focusProductId) {
        const target = allStoreProducts.find((p) => p.id === focusProductId);
        if (target) {
          if (target.id.startsWith('gold_weekly_')) {
            setSelectedWeeklyId(target.id);
          }
          setCheckoutProduct(target);
          return;
        }
      }
      setActiveView('store');
    },
    [allStoreProducts],
  );

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in could not be completed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleCompleteOnboarding = async (payload: OnboardingPayload) => {
    if (!user) return;
    setOnboardingSubmitting(true);
    setOnboardingError(null);
    const email = user.email || '';
    const photoUrl = (user.photoURL || '').slice(0, 600);

    const newPublic: PublicProfileDoc = {
      userId: user.uid,
      displayName: payload.displayName,
      age: payload.age,
      city: payload.city,
      country: payload.country,
      continent: payload.continent,
      bio: payload.bio,
      intention: payload.intention,
      language: payload.language,
      interestedIn: payload.interestedIn,
      verified: false,
      photoUrl,
      interests: ['Travel', 'Coffee', 'Music'],
      dailyStatus: payload.dailyStatus,
      dailyStatusMood: payload.dailyStatusMood,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const newPrivate: PrivateAccountDoc = {
      userId: user.uid,
      email,
      preferredLanguage: payload.language,
      firstPurchaseUsed: false,
      likesRemaining: 5,
      boostsRemaining: 0,
      revealsRemaining: 0,
      goldTier: 'free',
      goldExpiresAt: '',
      worldwidePassActive: false,
      boostActiveUntil: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'users_public', user.uid), newPublic);
      batch.set(doc(db, 'users_private', user.uid), newPrivate);
      if (payload.dailyStatus) {
        const statusDoc: DailyStatusDoc = {
          userId: user.uid,
          displayName: payload.displayName,
          city: payload.city,
          statusText: payload.dailyStatus,
          mood: payload.dailyStatusMood,
          photoUrl,
          isActive: true,
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, 'daily_statuses', user.uid), statusDoc);
      }
      await batch.commit();

      setPublicProfile({ ...newPublic });
      setPrivateAccount({ ...newPrivate });
      setNeedsOnboarding(false);
      showToast('Welcome to Cupid — 5 free likes & 50% first-purchase discount ready');
    } catch (err) {
      setOnboardingError(err instanceof Error ? err.message : 'Could not save profile.');
      handleFirestoreError(err, OperationType.WRITE, `users_public/${user.uid}`);
    } finally {
      setOnboardingSubmitting(false);
    }
  };

  const handleSaveStatus = async (statusText: string, mood: string) => {
    if (!user || !publicProfile) return;
    setStatusSaving(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users_public', user.uid), {
        dailyStatus: statusText,
        dailyStatusMood: mood,
        updatedAt: serverTimestamp(),
      });
      const statusDoc: DailyStatusDoc = {
        userId: user.uid,
        displayName: publicProfile.displayName,
        city: publicProfile.city,
        statusText,
        mood,
        photoUrl: publicProfile.photoUrl,
        isActive: true,
        updatedAt: serverTimestamp(),
      };
      batch.set(doc(db, 'daily_statuses', user.uid), statusDoc);
      await batch.commit();

      setPublicProfile({
        ...publicProfile,
        dailyStatus: statusText,
        dailyStatusMood: mood,
      });
      setStatuses((prev) => [
        statusDoc,
        ...prev.filter((s) => s.userId !== user.uid),
      ]);
      setStatusModalOpen(false);
      showToast('Daily status posted');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `daily_statuses/${user.uid}`);
    } finally {
      setStatusSaving(false);
    }
  };

  const handleClearStatus = async () => {
    if (!user || !publicProfile) return;
    setStatusSaving(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users_public', user.uid), {
        dailyStatus: '',
        dailyStatusMood: '',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'daily_statuses', user.uid), {
        userId: user.uid,
        displayName: publicProfile.displayName,
        city: publicProfile.city,
        statusText: '',
        mood: '',
        photoUrl: publicProfile.photoUrl,
        isActive: false,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      setPublicProfile({ ...publicProfile, dailyStatus: '', dailyStatusMood: '' });
      setStatuses((prev) => prev.filter((s) => s.userId !== user.uid));
      setStatusModalOpen(false);
      showToast('Daily status cleared');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `daily_statuses/${user.uid}`);
    } finally {
      setStatusSaving(false);
    }
  };

  const handlePass = async (profile: DiscoveryProfile) => {
    if (!user) return;
    const previousAction = swipedIds[profile.id];
    if (previousAction === 'pass') return;
    const swipeId = sanitizeId(`${user.uid}_${profile.id}`);
    setSwipedIds((prev) => ({ ...prev, [profile.id]: 'pass' }));
    const swipeRef = doc(db, 'swipes', swipeId);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(swipeRef);
        if (snap.exists()) {
          tx.update(swipeRef, {
            action: 'pass',
            createdAt: serverTimestamp(),
          });
        } else {
          tx.set(swipeRef, {
            fromUid: user.uid,
            toUid: profile.id,
            action: 'pass',
            createdAt: serverTimestamp(),
          });
        }
      });
    } catch (err) {
      setSwipedIds((prev) => {
        const next = { ...prev };
        if (previousAction) {
          next[profile.id] = previousAction;
        } else {
          delete next[profile.id];
        }
        return next;
      });
      handleFirestoreError(err, OperationType.WRITE, `swipes/${swipeId}`);
    }
  };

  const submitPositiveSwipe = async (
    profile: DiscoveryProfile,
    action: 'like' | 'superlike',
  ) => {
    if (!user || !privateAccount) return;

    const existingMatch = matches.find((m) => m.partnerId === profile.id);
    if (existingMatch) {
      setActiveMatchId(existingMatch.matchId);
      setActiveView('chat');
      return;
    }

    if (inFlightLikesRef.current.has(profile.id)) return;
    inFlightLikesRef.current.add(profile.id);

    const swipeId = sanitizeId(`${user.uid}_${profile.id}`);
    const matchId = sanitizeId(`${user.uid}_${profile.id}`);
    const privRef = doc(db, 'users_private', user.uid);
    const swipeRef = doc(db, 'swipes', swipeId);
    const matchRef = doc(db, 'matches', matchId);
    const opener =
      profile.openingLine ||
      `Hi! Glad we matched on Cupid. Hello from ${profile.city}!`;
    const shouldCreateMatch = Boolean(profile.reciprocalLike || profile.likedYou);

    let failingPath = `users_private/${user.uid}`;
    let failingOp: OperationType = OperationType.WRITE;

    try {
      const outcome = await runTransaction(db, async (tx) => {
        failingPath = `users_private/${user.uid}`;
        failingOp = OperationType.GET;
        const privSnap = await tx.get(privRef);
        if (!privSnap.exists()) {
          return { status: 'missing_account' as const };
        }
        const serverPriv = privSnap.data() as PrivateAccountDoc;
        const isUnlimited = serverPriv.goldTier !== 'free';

        failingPath = `swipes/${swipeId}`;
        const swipeSnap = await tx.get(swipeRef);

        failingPath = `matches/${matchId}`;
        const matchSnap = shouldCreateMatch ? await tx.get(matchRef) : null;

        if (matchSnap?.exists()) {
          return {
            status: 'already_matched' as const,
            matchId,
            likesRemaining: serverPriv.likesRemaining,
          };
        }

        const existingAction = swipeSnap.exists() ? swipeSnap.data().action : null;
        const alreadyPositive =
          existingAction === 'like' || existingAction === 'superlike';

        if (!alreadyPositive && !isUnlimited && serverPriv.likesRemaining <= 0) {
          return {
            status: 'out_of_likes' as const,
            likesRemaining: serverPriv.likesRemaining,
          };
        }

        let nextLikes = serverPriv.likesRemaining;
        if (!alreadyPositive && !isUnlimited) {
          nextLikes = serverPriv.likesRemaining - 1;
          failingPath = `users_private/${user.uid}`;
          failingOp = OperationType.UPDATE;
          tx.update(privRef, {
            likesRemaining: nextLikes,
            updatedAt: serverTimestamp(),
          });
        }

        if (!alreadyPositive || (action === 'superlike' && existingAction === 'like')) {
          failingPath = `swipes/${swipeId}`;
          if (swipeSnap.exists()) {
            failingOp = OperationType.UPDATE;
            tx.update(swipeRef, {
              action,
              createdAt: serverTimestamp(),
            });
          } else {
            failingOp = OperationType.CREATE;
            tx.set(swipeRef, {
              fromUid: user.uid,
              toUid: profile.id,
              action,
              createdAt: serverTimestamp(),
            });
          }
        }

        if (shouldCreateMatch) {
          const matchDoc: MatchDoc = {
            matchId,
            participants: [user.uid, profile.id],
            partnerId: profile.id,
            partnerName: profile.displayName,
            partnerCity: profile.city,
            partnerCountry: profile.country,
            partnerLanguage: profile.language,
            partnerPhotoUrl: profile.photoUrl || '',
            lastMessage: opener.slice(0, 290),
            lastMessageAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          failingPath = `matches/${matchId}`;
          failingOp = OperationType.CREATE;
          tx.set(matchRef, matchDoc);

          const msgRef = doc(collection(db, 'matches', matchId, 'messages'));
          failingPath = `matches/${matchId}/messages/${msgRef.id}`;
          failingOp = OperationType.CREATE;
          tx.set(msgRef, {
            authorUid: user.uid,
            senderRole: 'partner',
            originalText: opener.slice(0, 780),
            originalLang: profile.language,
            translatedText: '',
            translatedLang: '',
            createdAt: serverTimestamp(),
          });

          return {
            status: 'matched' as const,
            matchId,
            likesRemaining: nextLikes,
          };
        }

        return {
          status: 'liked' as const,
          likesRemaining: nextLikes,
        };
      });

      if (outcome.status === 'missing_account') {
        setNeedsOnboarding(true);
        return;
      }

      if (outcome.status === 'out_of_likes') {
        setPrivateAccount((prev) =>
          prev ? { ...prev, likesRemaining: outcome.likesRemaining } : prev,
        );
        showToast('Out of likes — grab 1 Like or 10 Likes Pack');
        handleOpenStore('addon_1_like');
        return;
      }

      setPrivateAccount((prev) =>
        prev ? { ...prev, likesRemaining: outcome.likesRemaining } : prev,
      );
      setSwipedIds((prev) => ({ ...prev, [profile.id]: action }));

      if (outcome.status === 'already_matched') {
        setActiveMatchId(outcome.matchId);
        setActiveView('chat');
      } else if (outcome.status === 'matched') {
        setMatchBanner({ partner: profile, matchId: outcome.matchId });
        void sendAppNotification({
          title: `It's a match with ${profile.displayName}!`,
          body: `You and ${profile.displayName} from ${profile.city} liked each other.`,
          tag: `cupid-match-${outcome.matchId}`,
          category: 'matches',
        });
        if (action === 'superlike') {
          showToast(`Super Like matched with ${profile.displayName}!`);
        }
      } else {
        showToast(
          action === 'superlike'
            ? `Super Liked ${profile.displayName}!`
            : `Liked ${profile.displayName}`,
        );
      }
    } catch (err) {
      handleFirestoreError(err, failingOp, failingPath);
    } finally {
      inFlightLikesRef.current.delete(profile.id);
    }
  };

  const handleLike = async (profile: DiscoveryProfile) => {
    await submitPositiveSwipe(profile, 'like');
  };

  const handleSuperLike = async (profile: DiscoveryProfile) => {
    await submitPositiveSwipe(profile, 'superlike');
  };

  const handleReveal = async (profile: DiscoveryProfile) => {
    if (!user || !privateAccount) return;
    if (inFlightRevealsRef.current.has(profile.id)) return;
    inFlightRevealsRef.current.add(profile.id);

    const revealId = sanitizeId(`${user.uid}_${profile.id}`);
    const privRef = doc(db, 'users_private', user.uid);
    const revealRef = doc(db, 'revealed_likes', revealId);
    let failingPath = `users_private/${user.uid}`;
    let failingOp: OperationType = OperationType.WRITE;

    try {
      const outcome = await runTransaction(db, async (tx) => {
        failingPath = `users_private/${user.uid}`;
        failingOp = OperationType.GET;
        const privSnap = await tx.get(privRef);
        if (!privSnap.exists()) {
          return { status: 'missing_account' as const };
        }
        const serverPriv = privSnap.data() as PrivateAccountDoc;

        failingPath = `revealed_likes/${revealId}`;
        const revealSnap = await tx.get(revealRef);
        if (revealSnap.exists()) {
          return {
            status: 'already_revealed' as const,
            revealsRemaining: serverPriv.revealsRemaining,
          };
        }

        const isGold = serverPriv.goldTier !== 'free';
        if (!isGold && serverPriv.revealsRemaining <= 0) {
          return {
            status: 'out_of_reveals' as const,
            revealsRemaining: serverPriv.revealsRemaining,
          };
        }

        let nextReveals = serverPriv.revealsRemaining;
        if (!isGold) {
          nextReveals = serverPriv.revealsRemaining - 1;
          failingPath = `users_private/${user.uid}`;
          failingOp = OperationType.UPDATE;
          tx.update(privRef, {
            revealsRemaining: nextReveals,
            updatedAt: serverTimestamp(),
          });
        }

        failingPath = `revealed_likes/${revealId}`;
        failingOp = OperationType.CREATE;
        tx.set(revealRef, {
          ownerUid: user.uid,
          targetProfileId: profile.id,
          createdAt: serverTimestamp(),
        });

        return { status: 'revealed' as const, revealsRemaining: nextReveals };
      });

      if (outcome.status === 'missing_account') {
        setNeedsOnboarding(true);
        return;
      }

      if (outcome.status === 'out_of_reveals') {
        setPrivateAccount((prev) =>
          prev ? { ...prev, revealsRemaining: outcome.revealsRemaining } : prev,
        );
        handleOpenStore('addon_1_reveal');
        return;
      }

      setPrivateAccount((prev) =>
        prev ? { ...prev, revealsRemaining: outcome.revealsRemaining } : prev,
      );
      setRevealedIds((prev) => (prev.includes(profile.id) ? prev : [...prev, profile.id]));
      if (outcome.status === 'revealed') {
        showToast(`Revealed ${profile.displayName}`);
        void sendAppNotification({
          title: `${profile.displayName} unlocked`,
          body: `Say hello to ${profile.displayName} from ${profile.city}.`,
          tag: `cupid-reveal-${profile.id}`,
          category: 'likes',
        });
      }
    } catch (err) {
      handleFirestoreError(err, failingOp, failingPath);
    } finally {
      inFlightRevealsRef.current.delete(profile.id);
    }
  };

  const handleActivateBoost = async () => {
    if (!user || !privateAccount) return;
    if (boostInFlightRef.current) return;
    boostInFlightRef.current = true;
    const boostUntil = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const privRef = doc(db, 'users_private', user.uid);
    try {
      const outcome = await runTransaction(db, async (tx) => {
        const privSnap = await tx.get(privRef);
        if (!privSnap.exists()) return { status: 'missing_account' as const };
        const serverPriv = privSnap.data() as PrivateAccountDoc;
        if (serverPriv.boostsRemaining <= 0) {
          return { status: 'out_of_boosts' as const, boostsRemaining: 0 };
        }
        const nextBoosts = serverPriv.boostsRemaining - 1;
        tx.update(privRef, {
          boostsRemaining: nextBoosts,
          boostActiveUntil: boostUntil,
          updatedAt: serverTimestamp(),
        });
        return { status: 'activated' as const, boostsRemaining: nextBoosts };
      });

      if (outcome.status === 'missing_account') {
        setNeedsOnboarding(true);
        return;
      }
      if (outcome.status === 'out_of_boosts') {
        setPrivateAccount((prev) => (prev ? { ...prev, boostsRemaining: 0 } : prev));
        handleOpenStore('addon_1_boost');
        return;
      }
      setPrivateAccount((prev) =>
        prev
          ? {
              ...prev,
              boostsRemaining: outcome.boostsRemaining,
              boostActiveUntil: boostUntil,
            }
          : prev,
      );
      showToast('Profile Boost active for 30 minutes');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users_private/${user.uid}`);
    } finally {
      boostInFlightRef.current = false;
    }
  };

  const handleConfirmCheckout = async (
    product: StoreProduct,
    meta: PaymentConfirmation,
  ) => {
    if (!user || !privateAccount) return;
    setCheckoutProcessing(true);
    const privRef = doc(db, 'users_private', user.uid);
    const purchaseRef = doc(collection(db, 'purchases'));
    let failingPath = `users_private/${user.uid}`;

    try {
      const result = await runTransaction(db, async (tx) => {
        failingPath = `users_private/${user.uid}`;
        const privSnap = await tx.get(privRef);
        if (!privSnap.exists()) {
          throw new Error('Account record not found.');
        }
        const serverPriv = privSnap.data() as PrivateAccountDoc;
        if (
          serverPriv.goldTier === 'monthly_999' &&
          product.goldTier &&
          product.goldTier !== 'monthly_999'
        ) {
          throw new Error(
            'Monthly Gold is already active. Downgrading to a weekly plan is not allowed.',
          );
        }
        const eligible = !serverPriv.firstPurchaseUsed;
        const price = computePrice(product.basePriceInr, eligible);

        const nextLikes = serverPriv.likesRemaining + (product.likesGrant || 0);
        const nextBoosts = serverPriv.boostsRemaining + (product.boostsGrant || 0);
        const nextReveals = serverPriv.revealsRemaining + (product.revealsGrant || 0);
        const nextGoldTier = product.goldTier || serverPriv.goldTier;
        const nextGoldExpires = product.goldTier
          ? new Date(
              Date.now() + (product.goldTier === 'monthly_999' ? 30 : 7) * 86400000,
            ).toISOString()
          : serverPriv.goldExpiresAt;
        const nextWorldwide =
          serverPriv.worldwidePassActive || Boolean(product.grantsWorldwidePass);

        const purchaseDoc: PurchaseDoc = {
          userId: user.uid,
          itemId: sanitizeId(product.id),
          itemLabel: product.label,
          category: product.category,
          basePriceInr: price.base,
          discountInr: price.discount,
          finalPriceInr: price.final,
          firstPurchaseApplied: eligible,
          paymentMethod: meta.paymentMethod.slice(0, 40),
          paymentProvider: meta.paymentProvider,
          paymentRef: meta.paymentRef.slice(0, 80),
          orderRef: meta.orderRef.slice(0, 80),
          createdAt: serverTimestamp(),
        };

        failingPath = `purchases/${purchaseRef.id}`;
        tx.set(purchaseRef, purchaseDoc);
        failingPath = `users_private/${user.uid}`;
        tx.update(privRef, {
          firstPurchaseUsed: true,
          likesRemaining: nextLikes,
          boostsRemaining: nextBoosts,
          revealsRemaining: nextReveals,
          goldTier: nextGoldTier,
          goldExpiresAt: nextGoldExpires,
          worldwidePassActive: nextWorldwide,
          updatedAt: serverTimestamp(),
        });

        return {
          purchaseDoc,
          price,
          nextLikes,
          nextBoosts,
          nextReveals,
          nextGoldTier,
          nextGoldExpires,
          nextWorldwide,
        };
      });

      setPrivateAccount((prev) =>
        prev
          ? {
              ...prev,
              firstPurchaseUsed: true,
              likesRemaining: result.nextLikes,
              boostsRemaining: result.nextBoosts,
              revealsRemaining: result.nextReveals,
              goldTier: result.nextGoldTier,
              goldExpiresAt: result.nextGoldExpires,
              worldwidePassActive: result.nextWorldwide,
            }
          : prev,
      );
      setPurchases((prev) => [{ id: purchaseRef.id, ...result.purchaseDoc }, ...prev]);
      showToast(`Unlocked ${product.label} (${formatInr(result.price.final)})`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, failingPath);
      throw err;
    } finally {
      setCheckoutProcessing(false);
    }
  };

  const handleUpdateLanguage = async (language: string) => {
    if (!user || !privateAccount) return;
    try {
      await updateDoc(doc(db, 'users_private', user.uid), {
        preferredLanguage: language,
        updatedAt: serverTimestamp(),
      });
      setPrivateAccount({ ...privateAccount, preferredLanguage: language });
      showToast(`Chat translation set to ${language}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users_private/${user.uid}`);
    }
  };

  const handleUpdateBio = async (bio: string) => {
    if (!user || !publicProfile) return;
    try {
      await updateDoc(doc(db, 'users_public', user.uid), {
        bio,
        updatedAt: serverTimestamp(),
      });
      setPublicProfile({ ...publicProfile, bio });
      showToast('Bio updated');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users_public/${user.uid}`);
    }
  };

  const handleSaveEditedProfile = async (payload: EditProfilePayload) => {
    if (!user || !publicProfile) return;
    setEditProfileSaving(true);
    setEditProfileError(null);
    const sanitizedAge = Math.min(
      LIMITS.ageMax,
      Math.max(LIMITS.ageMin, Math.trunc(Number(payload.age) || 18)),
    );
    const rawHeight = Math.trunc(Number(payload.heightCm) || 0);
    const sanitizedHeight =
      rawHeight >= LIMITS.heightMin && rawHeight <= LIMITS.heightMax ? rawHeight : 0;
    const sanitizedPhotos = (payload.photos || []).slice(0, LIMITS.photosMax);
    const sanitizedPhotoUrl = (payload.photoUrl || sanitizedPhotos[0] || '').trim();
    const sanitizedInterests = (payload.interests || [])
      .map((item) => item.trim().slice(0, 28))
      .filter(Boolean)
      .slice(0, LIMITS.interestsMax);
    const sanitizedLanguages = (payload.spokenLanguages || [])
      .map((item) => item.trim().slice(0, 32))
      .filter(Boolean)
      .slice(0, LIMITS.spokenLanguagesMax);
    const sanitizedMotherTongue = (payload.motherTongue || '')
      .trim()
      .slice(0, LIMITS.motherTongueMax);
    const sanitizedPromptAnswer = (payload.promptAnswer || '')
      .trim()
      .slice(0, LIMITS.promptAnswerMax);
    const sanitizedPromptQuestion = sanitizedPromptAnswer
      ? (payload.promptQuestion || '').trim().slice(0, 100)
      : '';

    const candidateFields: Record<string, unknown> = {
      displayName: payload.displayName.trim().slice(0, LIMITS.displayNameMax),
      age: sanitizedAge,
      city: payload.city.trim().slice(0, LIMITS.cityMax),
      country: payload.country.trim().slice(0, LIMITS.countryMax),
      continent: payload.continent,
      language: payload.language.trim().slice(0, 32),
      intention: payload.intention,
      bio: (payload.bio || '').trim().slice(0, LIMITS.bioMax),
      photoUrl: sanitizedPhotoUrl,
      photos: sanitizedPhotos,
      interests: sanitizedInterests,
      gender: (payload.gender || '').trim().slice(0, 32),
      interestedIn: payload.interestedIn,
      occupation: (payload.occupation || '').trim().slice(0, LIMITS.occupationMax),
      education: (payload.education || '').trim().slice(0, 60),
      religion: (payload.religion || '').trim().slice(0, 40),
      heightCm: sanitizedHeight,
      smoking: (payload.smoking || '').trim().slice(0, 30),
      drinking: (payload.drinking || '').trim().slice(0, 30),
      pets: (payload.pets || '').trim().slice(0, 30),
      kids: (payload.kids || '').trim().slice(0, 40),
      zodiac: (payload.zodiac || '').trim().slice(0, 24),
      spokenLanguages: sanitizedLanguages,
      motherTongue: sanitizedMotherTongue,
      promptQuestion: sanitizedPromptQuestion,
      promptAnswer: sanitizedPromptAnswer,
    };

    const existingRecord = publicProfile as unknown as Record<string, unknown>;
    const minimalUpdate: Record<string, unknown> = {};
    for (const [key, nextVal] of Object.entries(candidateFields)) {
      const prevVal = existingRecord[key];
      if (prevVal === undefined) {
        if (nextVal === '' || nextVal === 0) continue;
        if (Array.isArray(nextVal) && nextVal.length === 0) continue;
        if (
          key === 'photos' &&
          Array.isArray(nextVal) &&
          nextVal.length === 1 &&
          nextVal[0] === (publicProfile.photoUrl || '').trim()
        ) {
          continue;
        }
        if (
          key === 'spokenLanguages' &&
          Array.isArray(nextVal) &&
          nextVal.length === 1 &&
          nextVal[0] === (publicProfile.language || '').trim()
        ) {
          continue;
        }
      }
      const same =
        Array.isArray(nextVal) && Array.isArray(prevVal)
          ? nextVal.length === prevVal.length &&
            nextVal.every((item, idx) => item === prevVal[idx])
          : nextVal === prevVal;
      if (!same) {
        minimalUpdate[key] = nextVal;
      }
    }
    const changedKeys = Object.keys(minimalUpdate).sort();
    minimalUpdate.updatedAt = serverTimestamp();

    const publicUpdate = candidateFields as {
      displayName: string;
      age: number;
      city: string;
      country: string;
      continent: PublicProfileDoc['continent'];
      language: string;
      intention: PublicProfileDoc['intention'];
      bio: string;
      photoUrl: string;
      photos: string[];
      interests: string[];
      gender: string;
      interestedIn: NonNullable<PublicProfileDoc['interestedIn']>;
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
    };

    try {
      if (changedKeys.length > 0) {
        await updateDoc(doc(db, 'users_public', user.uid), minimalUpdate);
      }

      if (
        publicProfile.dailyStatus &&
        (changedKeys.includes('displayName') ||
          changedKeys.includes('city') ||
          changedKeys.includes('photoUrl'))
      ) {
        try {
          await setDoc(doc(db, 'daily_statuses', user.uid), {
            userId: user.uid,
            displayName: publicUpdate.displayName,
            city: publicUpdate.city,
            statusText: publicProfile.dailyStatus.slice(0, LIMITS.statusMax),
            mood: (publicProfile.dailyStatusMood || '').slice(0, LIMITS.moodMax),
            photoUrl: sanitizedPhotoUrl,
            isActive: true,
            updatedAt: serverTimestamp(),
          });
        } catch (statusErr) {
          console.warn(
            'Could not sync daily status after profile update:',
            statusErr,
          );
        }
      }

      setPublicProfile({
        ...publicProfile,
        ...publicUpdate,
      });
      setStatuses((prev) =>
        prev.map((s) =>
          s.userId === user.uid
            ? {
                ...s,
                displayName: publicUpdate.displayName,
                city: publicUpdate.city,
                photoUrl: publicUpdate.photoUrl,
              }
            : s,
        ),
      );
      setEditProfileOpen(false);
      setEditProfileError(null);
      showToast(
        publicUpdate.interestedIn === 'Everyone'
          ? 'Profile updated — showing everyone'
          : `Profile updated — showing only ${publicUpdate.interestedIn.toLowerCase()} profiles`,
      );
    } catch (err) {
      const failedChecks: string[] = [];
      let serverDiag: Record<string, unknown> = {};
      try {
        const [tokenResult, serverSnap] = await Promise.all([
          user.getIdTokenResult(),
          getDocFromServer(doc(db, 'users_public', user.uid)),
        ]);
        const claims = tokenResult.claims as Record<string, unknown>;
        const tokenEmailVerified = claims.email_verified === true;
        if (!tokenEmailVerified) failedChecks.push('token.email_verified!=true');
        if (claims.user_id !== user.uid && claims.sub !== user.uid) {
          failedChecks.push('token.uid!=user.uid');
        }
        const serverData = serverSnap.exists()
          ? (serverSnap.data() as Record<string, unknown>)
          : null;
        if (!serverData) {
          failedChecks.push('serverDocMissing');
        } else {
          const merged: Record<string, unknown> = { ...serverData, ...minimalUpdate };
          const checkStr = (k: string, min: number, max: number) => {
            if (!(k in merged)) return;
            const v = merged[k];
            if (typeof v !== 'string' || v.length < min || v.length > max) {
              failedChecks.push(`${k}:${typeof v}:${typeof v === 'string' ? v.length : 'na'}`);
            }
          };
          const checkPhoto = (k: string, v: unknown) => {
            if (typeof v !== 'string') {
              failedChecks.push(`${k}:notString`);
              return;
            }
            if (v.length > 200000) failedChecks.push(`${k}:len=${v.length}`);
            if (v.length > 0 && !/^(https?:\/\/|\/|data:image\/)/.test(v)) {
              failedChecks.push(`${k}:badPrefix`);
            }
          };
          if (serverData.userId !== user.uid) failedChecks.push('server.userId!=uid');
          if (typeof serverData.verified !== 'boolean') failedChecks.push(`server.verified:${typeof serverData.verified}`);
          if (typeof serverData.isPublic !== 'boolean') failedChecks.push(`server.isPublic:${typeof serverData.isPublic}`);
          if (!serverData.createdAt || typeof (serverData.createdAt as { toMillis?: unknown }).toMillis !== 'function') {
            failedChecks.push(`server.createdAt:${typeof serverData.createdAt}`);
          }
          if (typeof merged.age !== 'number' || !Number.isInteger(merged.age) || merged.age < 18 || merged.age > 99) {
            failedChecks.push(`age:${typeof merged.age}:${String(merged.age)}`);
          }
          if ('heightCm' in merged && (typeof merged.heightCm !== 'number' || !Number.isInteger(merged.heightCm) || (merged.heightCm !== 0 && (merged.heightCm < 120 || merged.heightCm > 230)))) {
            failedChecks.push(`heightCm:${typeof merged.heightCm}:${String(merged.heightCm)}`);
          }
          checkStr('displayName', 1, 60);
          checkStr('city', 1, 60);
          checkStr('country', 1, 60);
          checkStr('bio', 0, 320);
          checkStr('language', 2, 32);
          checkStr('dailyStatus', 0, 100);
          checkStr('dailyStatusMood', 0, 24);
          checkStr('gender', 0, 32);
          checkStr('occupation', 0, 60);
          checkStr('education', 0, 60);
          checkStr('religion', 0, 40);
          checkStr('smoking', 0, 30);
          checkStr('drinking', 0, 30);
          checkStr('pets', 0, 30);
          checkStr('kids', 0, 40);
          checkStr('zodiac', 0, 24);
          checkStr('motherTongue', 0, 40);
          checkStr('promptQuestion', 0, 100);
          checkStr('promptAnswer', 0, 220);
          if ('continent' in merged && !['Asia', 'Europe', 'North America', 'South America', 'Africa', 'Oceania'].includes(String(merged.continent))) {
            failedChecks.push(`continent:${String(merged.continent)}`);
          }
          if ('intention' in merged && !['Long-term relationship', 'Cultural exchange', 'Local friends & dating', 'Open to anything'].includes(String(merged.intention))) {
            failedChecks.push(`intention:${String(merged.intention)}`);
          }
          if ('interestedIn' in merged && !['Male', 'Female', 'Everyone'].includes(String(merged.interestedIn))) {
            failedChecks.push(`interestedIn:${String(merged.interestedIn)}`);
          }
          if ('photoUrl' in merged) checkPhoto('photoUrl', merged.photoUrl);
          if ('photos' in merged) {
            if (!Array.isArray(merged.photos) || merged.photos.length > 6) {
              failedChecks.push('photos:badArray');
            } else if (merged.photos.length > 0) {
              checkPhoto('photos[0]', merged.photos[0]);
            }
          }
          if ('interests' in merged) {
            if (!Array.isArray(merged.interests) || merged.interests.length > 8 || (merged.interests.length > 0 && typeof merged.interests[0] !== 'string')) {
              failedChecks.push('interests:badArray');
            }
          }
          if ('spokenLanguages' in merged) {
            if (!Array.isArray(merged.spokenLanguages) || merged.spokenLanguages.length > 6 || (merged.spokenLanguages.length > 0 && typeof merged.spokenLanguages[0] !== 'string')) {
              failedChecks.push('spokenLanguages:badArray');
            }
          }
          serverDiag = {
            tokenEmailVerified,
            serverKeys: Object.keys(serverData).sort(),
            serverCreatedAtType: serverData.createdAt ? typeof (serverData.createdAt as { toMillis?: unknown }).toMillis : 'missing',
            serverUpdatedAtType: serverData.updatedAt ? typeof (serverData.updatedAt as { toMillis?: unknown }).toMillis : 'missing',
            serverAgeType: typeof serverData.age,
            serverAgeInt: typeof serverData.age === 'number' && Number.isInteger(serverData.age),
            serverPhotoUrlLen: typeof serverData.photoUrl === 'string' ? serverData.photoUrl.length : -1,
            serverSignInProvider: tokenResult.signInProvider,
          };
        }
      } catch (diagErr) {
        serverDiag = { diagErr: diagErr instanceof Error ? diagErr.message : String(diagErr) };
      }

      const diag = {
        changedKeys,
        failedChecks,
        errCode: (err as { code?: string })?.code || 'unknown',
        ...serverDiag,
      };
      console.error('users_public update diagnostic:', JSON.stringify(diag));
      const detail =
        failedChecks.length > 0
          ? `checks: ${failedChecks.join(', ')}`
          : `fields: ${changedKeys.join(', ') || 'none'}; code: ${String(diag.errCode)}; emailVerifiedClaim: ${String(serverDiag.tokenEmailVerified)}`;
      setEditProfileError(
        err instanceof Error
          ? `Could not save profile: ${err.message} (${detail})`
          : `Could not save profile (${detail}).`,
      );
      handleFirestoreError(err, OperationType.UPDATE, `users_public/${user.uid}`);
    } finally {
      setEditProfileSaving(false);
    }
  };

  const handleSubmitVerification = async (submission: VerificationSubmission) => {
    if (!user) return;
    setVerificationSubmitting(true);
    const reqDoc: VerificationRequestDoc = {
      userId: user.uid,
      status: 'pending',
      documentType: 'passport',
      selfieSubmitted: true,
      passportSubmitted: true,
      selfieFileName: submission.selfieFileName,
      passportFileName: submission.passportFileName,
      passportLast4: submission.passportLast4,
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'verification_requests', user.uid), reqDoc);
      setVerificationRequest(reqDoc);
      setVerificationOpen(false);
      showToast('Verification submitted — now under review');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `verification_requests/${user.uid}`);
    } finally {
      setVerificationSubmitting(false);
    }
  };

  const handleSendMessage = async (match: MatchDoc, text: string) => {
    if (!user || !privateAccount) return;
    setSendingMessage(true);
    try {
      await addDoc(collection(db, 'matches', match.matchId, 'messages'), {
        authorUid: user.uid,
        senderRole: 'me',
        originalText: text,
        originalLang: privateAccount.preferredLanguage,
        translatedText: '',
        translatedLang: '',
        createdAt: serverTimestamp(),
      });
      prevMatchMessagesRef.current[match.matchId] = text.slice(0, 290);
      await updateDoc(doc(db, 'matches', match.matchId), {
        lastMessage: text.slice(0, 290),
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const partner = allProfiles.find((p) => p.id === match.partnerId);
      if (partner && !partner.isRealUser) {
        try {
          const resp = await fetch('/api/partner-reply', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              partnerName: partner.displayName,
              partnerCity: partner.city,
              partnerCountry: partner.country,
              partnerLanguage: partner.language,
              partnerBio: partner.bio,
              userMessage: text,
            }),
          });
          if (resp.ok) {
            const data = (await resp.json()) as { replyText?: string; language?: string };
            if (data.replyText) {
              const replyPreview = data.replyText.slice(0, 290);
              prevMatchMessagesRef.current[match.matchId] = replyPreview;
              await addDoc(collection(db, 'matches', match.matchId, 'messages'), {
                authorUid: user.uid,
                senderRole: 'partner',
                originalText: data.replyText.slice(0, 780),
                originalLang: data.language || partner.language,
                translatedText: '',
                translatedLang: '',
                createdAt: serverTimestamp(),
              });
              await updateDoc(doc(db, 'matches', match.matchId), {
                lastMessage: replyPreview,
                lastMessageAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              if (
                document.hidden ||
                activeViewRef.current !== 'chat' ||
                activeMatchIdRef.current !== match.matchId
              ) {
                void sendAppNotification({
                  title: `New message from ${partner.displayName}`,
                  body: data.replyText.slice(0, 140),
                  tag: `cupid-msg-${match.matchId}`,
                  category: 'messages',
                });
              }
            }
          }
        } catch {
          // Silently skip optional partner reply if offline
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `matches/${match.matchId}/messages`);
    } finally {
      setSendingMessage(false);
    }
  };

  const handleTranslateMessage = async (
    matchId: string,
    msg: ChatMessageDoc,
    targetLang: string,
  ) => {
    const resp = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: msg.originalText,
        sourceLanguage: msg.originalLang,
        targetLanguage: targetLang,
      }),
    });
    const data = (await resp.json()) as { translatedText?: string; error?: string };
    if (!resp.ok || !data.translatedText) {
      throw new Error(data.error || 'Translation failed.');
    }
    if (!msg.id) return;
    await updateDoc(doc(db, 'matches', matchId, 'messages', msg.id), {
      translatedText: data.translatedText.slice(0, 780),
      translatedLang: targetLang,
    });
  };

  const handleFetchIcebreakers = async (match: MatchDoc): Promise<string[]> => {
    const partner = allProfiles.find((p) => p.id === match.partnerId);
    const resp = await fetch('/api/icebreaker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partnerName: match.partnerName,
        partnerCity: match.partnerCity,
        partnerCountry: match.partnerCountry,
        partnerInterests: partner?.interests || [],
        targetLanguage: privateAccount?.preferredLanguage || 'English',
      }),
    });
    const data = (await resp.json()) as { suggestions?: string[]; error?: string };
    if (!resp.ok) throw new Error(data.error || 'Could not load openers.');
    return data.suggestions || [];
  };

  const handleResetPasses = async () => {
    if (!user) return;
    const passedProfileIds = Object.entries(swipedIds)
      .filter(([, action]) => action === 'pass')
      .map(([profileId]) => profileId);

    setSwipedIds((prev) => {
      const next: Record<string, 'like' | 'pass' | 'superlike'> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (v !== 'pass') next[k] = v;
      }
      return next;
    });

    if (passedProfileIds.length > 0) {
      try {
        const batch = writeBatch(db);
        for (const profileId of passedProfileIds) {
          batch.delete(doc(db, 'swipes', sanitizeId(`${user.uid}_${profileId}`)));
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'swipes');
      }
    }

    showToast('Passed profiles restored for browsing');
  };

  if (!authReady || (user && profileLoading)) {
    return (
      <div className="min-h-screen cupid-canvas flex items-center justify-center">
        <div className="text-center space-y-3">
          <p className="font-display text-2xl font-bold rose-violet-text">Cupid</p>
          <p className="text-xs text-[#a199b5]">Loading your profile…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthLanding
        onSignIn={handleGoogleSignIn}
        loading={authLoading}
        error={authError}
      />
    );
  }

  if (needsOnboarding || !publicProfile || !privateAccount) {
    return (
      <OnboardingModal
        defaultName={user.displayName?.split(' ')[0] || ''}
        email={user.email || ''}
        submitting={onboardingSubmitting}
        error={onboardingError}
        onSubmit={handleCompleteOnboarding}
      />
    );
  }

  const navItems: Array<{ id: AppView; label: string; icon: typeof Compass }> = [
    { id: 'discover', label: 'Discover', icon: Compass },
    { id: 'likes', label: 'Likes', icon: Heart },
    { id: 'chat', label: 'Chat', icon: MessageCircle },
    { id: 'store', label: 'Plus', icon: Crown },
  ];

  const firstOfferDiscountActive = !privateAccount.firstPurchaseUsed;

  return (
    <div className="min-h-screen cupid-canvas flex flex-col lg:flex-row">
      {/* Toast feedback */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] glass-panel rounded-2xl px-4 py-2.5 text-xs font-medium text-white shadow-2xl border border-rose-400/30 animate-toast-in whitespace-nowrap">
          {toast}
        </div>
      )}

      {/* Offline banner */}
      {!isOnline && (
        <div className="fixed bottom-[72px] lg:bottom-4 left-1/2 -translate-x-1/2 z-[55] rounded-2xl bg-[#2a1228]/95 border border-amber-400/35 px-4 py-2 text-xs font-medium text-amber-100 shadow-xl backdrop-blur-md whitespace-nowrap">
          You&apos;re offline — showing cached Cupid view
        </div>
      )}

      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-white/8 bg-[#0b0812]/80 backdrop-blur-xl p-5 justify-between">
        <div className="space-y-8">
          <div className="px-2">
            <span className="font-display text-2xl font-bold tracking-tight rose-violet-text">
              Cupid
            </span>
          </div>

          <nav className="space-y-1.5" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`w-full min-h-[46px] px-3.5 rounded-2xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'rose-violet-gradient text-white shadow-lg shadow-rose-950/35'
                      : 'text-[#a199b5] hover:text-white hover:bg-white/6'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{item.label}</span>
                  {item.id === 'chat' && matches.length > 0 && (
                    <span className="ml-auto text-xs tabular-nums opacity-85">
                      {matches.length}
                    </span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setActiveView('profile')}
              className={`w-full min-h-[46px] px-3.5 rounded-2xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                activeView === 'profile'
                  ? 'rose-violet-gradient text-white'
                  : 'text-[#a199b5] hover:text-white hover:bg-white/6'
              }`}
            >
              <UserIcon className="w-5 h-5 shrink-0" />
              <span>Profile</span>
            </button>
          </nav>
        </div>

        <div className="space-y-3">
          {firstOfferDiscountActive && (
            <button
              type="button"
              onClick={() => setActiveView('store')}
              className="w-full rounded-2xl p-3.5 text-left bg-gradient-to-br from-rose-500/20 to-violet-500/20 border border-rose-400/30 hover:border-rose-400/50 transition-colors space-y-1"
            >
              <p className="text-xs font-semibold text-white">50% off first purchase</p>
              <p className="text-[11px] text-rose-100/80 tabular-nums">
                Weekly Gold from ₹100 · Pass ₹500
              </p>
            </button>
          )}

          <div className="glass-subtle rounded-2xl p-3 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStatusModalOpen(true)}
              aria-label="Set or edit daily status"
              title="Tap to add or edit daily status"
              className="relative shrink-0 group focus:outline-none"
            >
              <span
                className={`block w-11 h-11 rounded-full p-[2px] transition-transform group-hover:scale-105 ${
                  publicProfile.dailyStatus
                    ? 'rose-violet-gradient'
                    : 'border border-dashed border-fuchsia-400/60'
                }`}
              >
                <AvatarPortrait
                  src={publicProfile.photoUrl}
                  alt={publicProfile.displayName}
                  initials={publicProfile.displayName.slice(0, 2).toUpperCase()}
                  fallbackGradient="linear-gradient(135deg, #f52095, #8b2cf5)"
                  className="w-full h-full rounded-full border border-[#0b0812]"
                  showMonogramSize="sm"
                />
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">
                {publicProfile.displayName}
              </p>
              <p className="text-[11px] text-[#a199b5] truncate tabular-nums">
                {publicProfile.dailyStatus
                  ? `${publicProfile.dailyStatusMood} · ${publicProfile.dailyStatus}`
                  : privateAccount.goldTier !== 'free'
                    ? 'Gold active'
                    : `${privateAccount.likesRemaining} likes · ${privateAccount.revealsRemaining} reveals`}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Slim Top App Bar (hidden on Discover for full-bleed photo feed) */}
      <header
        className={`${
          activeView === 'discover' ? 'hidden' : 'flex'
        } lg:hidden sticky top-0 z-30 h-[52px] px-4 bg-[#09070e]/85 backdrop-blur-lg border-b border-white/8 items-center justify-between gap-4`}
      >
        <span className="font-display text-lg font-bold tracking-tight rose-violet-text whitespace-nowrap shrink-0">
          Cupid
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView('store')}
            className="min-h-[36px] px-3 rounded-xl bg-white/8 text-[11px] font-medium text-rose-200 inline-flex items-center gap-1 whitespace-nowrap tabular-nums"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>
              {firstOfferDiscountActive
                ? '50% off'
                : privateAccount.goldTier !== 'free'
                  ? 'Gold'
                  : `${privateAccount.likesRemaining} likes`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('profile')}
            aria-label="Open profile"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <AvatarPortrait
              src={publicProfile.photoUrl}
              alt={publicProfile.displayName}
              initials={publicProfile.displayName.slice(0, 2).toUpperCase()}
              fallbackGradient="linear-gradient(135deg, #f43f7a, #7e22ce)"
              className="w-8 h-8 rounded-full border border-white/20"
              showMonogramSize="sm"
            />
          </button>
        </div>
      </header>

      {/* Main Content Stage */}
      <main
        className={
          activeView === 'discover'
            ? 'flex-1 w-full p-0 pb-16 lg:py-4 lg:px-6 lg:pb-4 flex flex-col lg:items-center lg:justify-center'
            : 'flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-10'
        }
      >
        {activeView === 'discover' && (
          <DiscoverView
            profiles={allProfiles}
            swipedIds={swipedIds}
            privateAccount={privateAccount}
            defaultInterestedIn={userPreference}
            onLike={handleLike}
            onSuperLike={handleSuperLike}
            onPass={handlePass}
            onResetPasses={handleResetPasses}
            onOpenStore={handleOpenStore}
            onOpenRadar={() => setActiveView('map')}
          />
        )}

        {activeView === 'map' && (
          <RadarMapView
            profiles={preferredProfiles}
            currentUserPublic={publicProfile}
            privateAccount={privateAccount}
            onLike={handleLike}
            onOpenStore={handleOpenStore}
            onActivateBoost={handleActivateBoost}
          />
        )}

        {activeView === 'likes' && (
          <LikesView
            profiles={preferredProfiles}
            revealedIds={revealedIds}
            privateAccount={privateAccount}
            onReveal={handleReveal}
            onLike={handleLike}
            onOpenStore={handleOpenStore}
          />
        )}

        {activeView === 'chat' && (
          <ChatView
            matches={matches}
            activeMatchId={activeMatchId}
            messages={messages}
            profiles={allProfiles}
            privateAccount={privateAccount}
            loadingMessages={loadingMessages}
            sending={sendingMessage}
            onSelectMatch={setActiveMatchId}
            onSendMessage={handleSendMessage}
            onTranslateMessage={handleTranslateMessage}
            onFetchIcebreakers={handleFetchIcebreakers}
            onGoDiscover={() => setActiveView('discover')}
          />
        )}

        {activeView === 'store' && (
          <StoreView
            privateAccount={privateAccount}
            selectedWeeklyId={selectedWeeklyId}
            onSelectWeeklyId={setSelectedWeeklyId}
            onBuyProduct={(product) => setCheckoutProduct(product)}
          />
        )}

        {activeView === 'profile' && (
          <ProfileView
            publicProfile={publicProfile}
            privateAccount={privateAccount}
            purchases={purchases}
            verificationRequest={verificationRequest}
            onOpenEditProfile={() => setEditProfileOpen(true)}
            onOpenVerification={() => setVerificationOpen(true)}
            onOpenStatusComposer={() => setStatusModalOpen(true)}
            onUpdateLanguage={handleUpdateLanguage}
            onUpdateBio={handleUpdateBio}
            onOpenStore={() => setActiveView('store')}
            onNotifyToast={showToast}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation (64px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#0b0812]/94 backdrop-blur-xl border-t border-white/10 grid grid-cols-4 items-center px-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-fuchsia-400' : 'text-[#a199b5]'
              }`}
            >
              <Icon className="w-[20px] h-[20px]" />
              <span className="text-[10px] font-medium whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {statusModalOpen && (
        <StatusComposerModal
          initialText={publicProfile.dailyStatus}
          initialMood={publicProfile.dailyStatusMood}
          saving={statusSaving}
          onClose={() => setStatusModalOpen(false)}
          onSave={handleSaveStatus}
          onClear={handleClearStatus}
        />
      )}

      {editProfileOpen && (
        <EditProfileModal
          profile={publicProfile}
          saving={editProfileSaving}
          saveError={editProfileError}
          onClose={() => {
            setEditProfileOpen(false);
            setEditProfileError(null);
          }}
          onSave={handleSaveEditedProfile}
        />
      )}

      {verificationOpen && (
        <VerificationModal
          existingRequest={verificationRequest}
          submitting={verificationSubmitting}
          onClose={() => setVerificationOpen(false)}
          onSubmit={handleSubmitVerification}
        />
      )}

      {checkoutProduct && (
        <CheckoutModal
          product={checkoutProduct}
          firstPurchaseEligible={firstOfferDiscountActive}
          userEmail={user.email || ''}
          userName={publicProfile.displayName}
          processing={checkoutProcessing}
          onClose={() => setCheckoutProduct(null)}
          onConfirm={handleConfirmCheckout}
        />
      )}

      {matchBanner && (
        <MatchOverlay
          currentUser={publicProfile}
          partner={matchBanner.partner}
          onStartChat={() => {
            setActiveMatchId(matchBanner.matchId);
            setMatchBanner(null);
            setActiveView('chat');
          }}
          onKeepBrowsing={() => setMatchBanner(null)}
        />
      )}
    </div>
  );
}
