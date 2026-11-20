import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { LEGAL_TERMS } from '../data/legalTerms';
import {
  BACKEND_MODE,
  BackendMode,
  dotnetAdminResolveUpgradeRequest,
  dotnetAdminUpdateUserSubscription,
  dotnetBulkImportTerms,
  dotnetConsumeCredit,
  dotnetCreateUpgradeRequest,
  dotnetDeleteGlossaryTerm,
  dotnetFetchAdminSnapshot,
  dotnetFetchAllGlossaryTerms,
  dotnetFetchLibrary,
  dotnetFetchMe,
  dotnetLogin,
  dotnetRegister,
  dotnetRemoveAiAnalysis,
  dotnetRemovePetitionDraft,
  dotnetRemoveTermBookmark,
  dotnetSaveAiAnalysis,
  dotnetSavePetitionDraft,
  dotnetSaveTermBookmark,
  dotnetUpdatePreferences,
  dotnetUpdateTermNote,
  DotnetUserDto,
  getStoredDotnetToken,
  IS_DOTNET_MODE,
  mapDotnetUserToProfile,
  setStoredDotnetToken,
} from '../lib/dotnetClient';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  toSafeDocId,
} from '../lib/firebase';
import { loadCachedCloudTerms, saveCachedCloudTerms } from '../lib/glossaryDb';
import {
  AccountPlan,
  AiAnalysisResult,
  AiUsageLogRecord,
  BranchFilter,
  ContractClauseResult,
  LegalBranch,
  LegalTerm,
  PetitionDraftResult,
  SavedAiAnalysisRecord,
  SavedPetitionRecord,
  SavedTermRecord,
  SubscriptionPackage,
  SubscriptionRequestRecord,
  SubscriptionStatus,
  UserProfileRecord,
} from '../types/legal';

const ADMIN_EMAILS = new Set([
  'stellarwanderer2000@gmail.com',
  'mojtabaa.abedzadeh@gmail.com',
]);

interface FirebaseContextValue {
  backendMode: BackendMode;
  user: User | null;
  isAdmin: boolean;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  profile: UserProfileRecord | null;
  savedTerms: SavedTermRecord[];
  savedAnalyses: SavedAiAnalysisRecord[];
  savedPetitions: SavedPetitionRecord[];
  myUpgradeRequests: SubscriptionRequestRecord[];
  adminUsers: UserProfileRecord[];
  adminUpgradeRequests: SubscriptionRequestRecord[];
  adminUsageLogs: AiUsageLogRecord[];
  cloudTerms: LegalTerm[];
  allTerms: LegalTerm[];
  cloudTermsLoading: boolean;
  refreshCloudTerms: () => Promise<void>;
  adminBulkImportTerms: (
    terms: LegalTerm[],
    stageTag?: string,
    onProgress?: (done: number, total: number) => void
  ) => Promise<{ imported: number; failed: number }>;
  adminDeleteCloudTerm: (termId: string) => Promise<boolean>;
  signInWithGoogle: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  registerWithEmail: (
    fullName: string,
    email: string,
    password: string,
    referralCode?: string
  ) => Promise<boolean>;
  signOutUser: () => Promise<void>;
  updatePreferredBranch: (branch: BranchFilter) => Promise<void>;
  consumeAiCredit: (
    feature?: 'analyze' | 'compare' | 'petition' | 'clause',
    querySummary?: string,
    cost?: 1 | 2
  ) => Promise<{ ok: boolean; error?: string }>;
  requestPackageUpgrade: (pkg: SubscriptionPackage, paymentRef?: string) => Promise<boolean>;
  adminUpdateUserSubscription: (
    targetUid: string,
    updates: {
      plan: AccountPlan;
      creditsRemaining: number;
      subscriptionStatus: SubscriptionStatus;
    }
  ) => Promise<boolean>;
  adminResolveUpgradeRequest: (
    request: SubscriptionRequestRecord,
    decision: 'approved' | 'rejected'
  ) => Promise<boolean>;
  saveTermBookmark: (
    term: Pick<LegalTerm, 'id' | 'titleFa' | 'titleEn' | 'branch' | 'definitionFa' | 'legalBasis'> & {
      source?: 'glossary' | 'ai';
    },
    note?: string,
    mastery?: 'learning' | 'mastered'
  ) => Promise<boolean>;
  updateTermNoteAndMastery: (
    termId: string,
    note: string,
    mastery: 'learning' | 'mastered'
  ) => Promise<boolean>;
  removeTermBookmark: (termId: string) => Promise<boolean>;
  saveAiAnalysis: (analysis: AiAnalysisResult) => Promise<boolean>;
  removeAiAnalysis: (analysisId: string) => Promise<boolean>;
  savePetitionDraft: (draft: PetitionDraftResult | ContractClauseResult) => Promise<boolean>;
  removePetitionDraft: (petitionId: string) => Promise<boolean>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

const VALID_BRANCHES: LegalBranch[] = ['civil', 'criminal', 'commercial', 'procedure', 'public'];

function normalizeBranch(branch: string): LegalBranch {
  return (VALID_BRANCHES.includes(branch as LegalBranch) ? branch : 'civil') as LegalBranch;
}

function clampStr(value: string | undefined | null, max: number, fallback = ''): string {
  const clean = (value ?? fallback).trim();
  return clean.slice(0, max);
}

function toDotnetAuthUser(dto: DotnetUserDto): User {
  return {
    uid: dto.uid,
    email: dto.email,
    displayName: dto.displayName || dto.fullName,
    emailVerified: true,
    getIdToken: async () => getStoredDotnetToken() || '',
  } as unknown as User;
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [dotnetAdminFlag, setDotnetAdminFlag] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [savedTerms, setSavedTerms] = useState<SavedTermRecord[]>([]);
  const [savedAnalyses, setSavedAnalyses] = useState<SavedAiAnalysisRecord[]>([]);
  const [savedPetitions, setSavedPetitions] = useState<SavedPetitionRecord[]>([]);
  const [myUpgradeRequests, setMyUpgradeRequests] = useState<SubscriptionRequestRecord[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserProfileRecord[]>([]);
  const [adminUpgradeRequests, setAdminUpgradeRequests] = useState<SubscriptionRequestRecord[]>([]);
  const [adminUsageLogs, setAdminUsageLogs] = useState<AiUsageLogRecord[]>([]);
  const [cloudTerms, setCloudTerms] = useState<LegalTerm[]>([]);
  const [cloudTermsLoading, setCloudTermsLoading] = useState(false);

  const isAdmin = IS_DOTNET_MODE
    ? dotnetAdminFlag || Boolean(user?.email && ADMIN_EMAILS.has(user.email.toLowerCase()))
    : Boolean(user?.email && ADMIN_EMAILS.has(user.email.toLowerCase()) && user?.emailVerified);

  const syncDotnetUserState = useCallback(async (dto: DotnetUserDto) => {
    const admin = Boolean(dto.isAdmin || ADMIN_EMAILS.has(dto.email.toLowerCase()));
    setUser(toDotnetAuthUser(dto));
    setDotnetAdminFlag(admin);
    setProfile(mapDotnetUserToProfile(dto));

    const lib = await dotnetFetchLibrary();
    if (lib) {
      setSavedTerms(lib.savedTerms || []);
      setSavedAnalyses(lib.savedAnalyses || []);
      setSavedPetitions(lib.savedPetitions || []);
      setMyUpgradeRequests(lib.myUpgradeRequests || []);
    }

    if (admin) {
      const snap = await dotnetFetchAdminSnapshot();
      setAdminUsers(snap.users);
      setAdminUpgradeRequests(snap.upgradeRequests);
      setAdminUsageLogs(snap.usageLogs);
    } else {
      setAdminUsers([]);
      setAdminUpgradeRequests([]);
      setAdminUsageLogs([]);
    }
  }, []);

  const refreshCloudTerms = useCallback(async () => {
    setCloudTermsLoading(true);
    try {
      if (IS_DOTNET_MODE) {
        const fetched = await dotnetFetchAllGlossaryTerms();
        setCloudTerms(fetched);
        if (fetched.length > 0) {
          await saveCachedCloudTerms(fetched);
        }
        return;
      }
      const snap = await getDocs(collection(db, 'legalTerms'));
      const fetched: LegalTerm[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.termId || d.id),
          titleFa: String(data.titleFa || ''),
          titleEn: String(data.titleEn || ''),
          branch: normalizeBranch(String(data.branch || 'civil')),
          subBranch: data.subBranch ? String(data.subBranch) : undefined,
          definitionFa: String(data.definitionFa || ''),
          legalBasis: String(data.legalBasis || ''),
          exampleFa: String(data.exampleFa || ''),
          precedentFa: data.precedentFa ? String(data.precedentFa) : undefined,
          examTipFa: data.examTipFa ? String(data.examTipFa) : undefined,
          relatedIds: Array.isArray(data.relatedIds) ? data.relatedIds.map((x) => String(x)) : [],
          stageTag: data.stageTag ? String(data.stageTag) : undefined,
        };
      });
      setCloudTerms(fetched);
      if (fetched.length > 0) {
        await saveCachedCloudTerms(fetched);
      }
    } catch {
      // Fall back silently to IndexedDB cache / built-in terms when offline
    } finally {
      setCloudTermsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void loadCachedCloudTerms().then((cached) => {
      if (active && cached.length > 0) {
        setCloudTerms(cached);
      }
    });
    void refreshCloudTerms();
    return () => {
      active = false;
    };
  }, [refreshCloudTerms]);

  const allTerms = useMemo(() => {
    if (cloudTerms.length === 0) return LEGAL_TERMS;
    const byId = new Map<string, LegalTerm>();
    for (const t of LEGAL_TERMS) {
      byId.set(t.id, t);
    }
    for (const ct of cloudTerms) {
      byId.set(ct.id, ct);
    }
    return Array.from(byId.values());
  }, [cloudTerms]);

  const ensureUserProfile = useCallback(async (firebaseUser: User) => {
    const userPath = `users/${firebaseUser.uid}`;
    const userRef = doc(db, 'users', firebaseUser.uid);
    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        const displayName = clampStr(
          firebaseUser.displayName || firebaseUser.email?.split('@')[0],
          120,
          'کاربر حقوقی'
        );
        await setDoc(userRef, {
          uid: firebaseUser.uid,
          displayName,
          preferredBranch: 'all',
          plan: 'free',
          creditsRemaining: 10,
          creditsUsed: 0,
          subscriptionStatus: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const data = snap.data();
        if (!('plan' in data)) {
          await updateDoc(userRef, {
            plan: 'free',
            creditsRemaining: 10,
            creditsUsed: 0,
            subscriptionStatus: 'active',
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, userPath);
    }
  }, []);

  useEffect(() => {
    if (IS_DOTNET_MODE) {
      let active = true;
      void (async () => {
        try {
          const me = await dotnetFetchMe();
          if (active && me) {
            await syncDotnetUserState(me);
          }
        } finally {
          if (active) setAuthReady(true);
        }
      })();
      return () => {
        active = false;
      };
    }

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          await ensureUserProfile(firebaseUser);
        } catch (err) {
          console.error(err);
        }
      } else {
        setProfile(null);
        setSavedTerms([]);
        setSavedAnalyses([]);
        setSavedPetitions([]);
        setMyUpgradeRequests([]);
        setAdminUsers([]);
        setAdminUpgradeRequests([]);
        setAdminUsageLogs([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [ensureUserProfile, syncDotnetUserState]);

  useEffect(() => {
    if (IS_DOTNET_MODE || !authReady || !user) return;

    const profilePath = `users/${user.uid}`;
    const unsubProfile = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfileRecord);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, profilePath);
      }
    );

    const termsPath = `users/${user.uid}/savedTerms`;
    const termsQuery = query(
      collection(db, 'users', user.uid, 'savedTerms'),
      where('userId', '==', user.uid),
      orderBy('updatedAt', 'desc')
    );
    const unsubTerms = onSnapshot(
      termsQuery,
      (snap) => {
        setSavedTerms(snap.docs.map((d) => d.data() as SavedTermRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, termsPath);
      }
    );

    const analysesPath = `users/${user.uid}/aiAnalyses`;
    const analysesQuery = query(
      collection(db, 'users', user.uid, 'aiAnalyses'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );
    const unsubAnalyses = onSnapshot(
      analysesQuery,
      (snap) => {
        setSavedAnalyses(snap.docs.map((d) => d.data() as SavedAiAnalysisRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, analysesPath);
      }
    );

    const petitionsPath = `users/${user.uid}/petitions`;
    const petitionsQuery = query(
      collection(db, 'users', user.uid, 'petitions'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );
    const unsubPetitions = onSnapshot(
      petitionsQuery,
      (snap) => {
        setSavedPetitions(snap.docs.map((d) => d.data() as SavedPetitionRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, petitionsPath);
      }
    );

    const reqPath = 'subscriptionRequests';
    const myReqQuery = query(
      collection(db, 'subscriptionRequests'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );
    const unsubMyRequests = onSnapshot(
      myReqQuery,
      (snap) => {
        setMyUpgradeRequests(snap.docs.map((d) => d.data() as SubscriptionRequestRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, reqPath);
      }
    );

    return () => {
      unsubProfile();
      unsubTerms();
      unsubAnalyses();
      unsubPetitions();
      unsubMyRequests();
    };
  }, [authReady, user]);

  useEffect(() => {
    if (IS_DOTNET_MODE || !authReady || !user || !isAdmin) return;

    const unsubAllUsers = onSnapshot(
      query(collection(db, 'users'), orderBy('updatedAt', 'desc')),
      (snap) => {
        setAdminUsers(snap.docs.map((d) => d.data() as UserProfileRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'users');
      }
    );

    const unsubAllRequests = onSnapshot(
      query(collection(db, 'subscriptionRequests'), orderBy('createdAt', 'desc')),
      (snap) => {
        setAdminUpgradeRequests(snap.docs.map((d) => d.data() as SubscriptionRequestRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'subscriptionRequests');
      }
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'aiUsageLogs'), orderBy('createdAt', 'desc'), limit(60)),
      (snap) => {
        setAdminUsageLogs(snap.docs.map((d) => d.data() as AiUsageLogRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'aiUsageLogs');
      }
    );

    return () => {
      unsubAllUsers();
      unsubAllRequests();
      unsubLogs();
    };
  }, [authReady, user, isAdmin]);

  const adminBulkImportTerms = useCallback(
    async (
      terms: LegalTerm[],
      stageTag = 'stage-1',
      onProgress?: (done: number, total: number) => void
    ): Promise<{ imported: number; failed: number }> => {
      if (!user || !isAdmin || terms.length === 0) {
        return { imported: 0, failed: terms.length };
      }

      if (IS_DOTNET_MODE) {
        const res = await dotnetBulkImportTerms(terms, stageTag, onProgress);
        await refreshCloudTerms();
        return res;
      }

      let imported = 0;
      let failed = 0;
      const chunkSize = 300;
      const total = terms.length;

      for (let i = 0; i < total; i += chunkSize) {
        const chunk = terms.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        for (const item of chunk) {
          const safeId = /^[a-zA-Z0-9_-]+$/.test(item.id)
            ? item.id.slice(0, 100)
            : toSafeDocId('term', item.titleFa);

          const payload: Record<string, unknown> = {
            termId: safeId,
            titleFa: clampStr(item.titleFa, 150, 'اصطلاح حقوقی'),
            titleEn: clampStr(item.titleEn, 150),
            branch: normalizeBranch(item.branch),
            definitionFa: clampStr(item.definitionFa, 2000, 'تعریف حقوقی'),
            legalBasis: clampStr(item.legalBasis, 300),
            exampleFa: clampStr(item.exampleFa, 1500),
            relatedIds: (item.relatedIds || [])
              .map((r) => clampStr(r, 100))
              .filter(Boolean)
              .slice(0, 10),
            stageTag: clampStr(item.stageTag || stageTag, 60, 'stage-1'),
            updatedAt: serverTimestamp(),
          };
          if (item.subBranch?.trim()) {
            payload.subBranch = clampStr(item.subBranch, 100);
          }
          if (item.precedentFa?.trim()) {
            payload.precedentFa = clampStr(item.precedentFa, 800);
          }
          if (item.examTipFa?.trim()) {
            payload.examTipFa = clampStr(item.examTipFa, 600);
          }

          batch.set(doc(db, 'legalTerms', safeId), payload);
        }

        try {
          await batch.commit();
          imported += chunk.length;
        } catch (err) {
          failed += chunk.length;
          handleFirestoreError(err, OperationType.WRITE, 'legalTerms');
        }
        onProgress?.(Math.min(total, i + chunk.length), total);
      }

      await refreshCloudTerms();
      return { imported, failed };
    },
    [user, isAdmin, refreshCloudTerms]
  );

  const adminDeleteCloudTerm = useCallback(
    async (termId: string) => {
      if (!user || !isAdmin) return false;
      if (IS_DOTNET_MODE) {
        const ok = await dotnetDeleteGlossaryTerm(termId);
        if (ok) await refreshCloudTerms();
        return ok;
      }
      const docPath = `legalTerms/${termId}`;
      try {
        await deleteDoc(doc(db, 'legalTerms', termId));
        await refreshCloudTerms();
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
    },
    [user, isAdmin, refreshCloudTerms]
  );

  const signInWithGoogle = useCallback(async () => {
    if (IS_DOTNET_MODE) {
      setAuthError('در نسخه ASP.NET Core / SQL Server، لطفاً از تب «حساب کاربری» با ایمیل و رمز عبور وارد شوید.');
      return false;
    }
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        await ensureUserProfile(result.user);
      }
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('پنجره ورود گوگل بسته شد. در صورت تمایل دوباره تلاش کنید.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('مرورگر پنجره ورود را مسدود کرد. لطفاً اجازه باز شدن پنجره (Popup) را بدهید.');
      } else {
        setAuthError('ورود با حساب گوگل انجام نشد. لطفاً دوباره امتحان کنید.');
      }
      return false;
    } finally {
      setIsSigningIn(false);
    }
  }, [ensureUserProfile]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      setIsSigningIn(true);
      setAuthError(null);
      try {
        const result = await dotnetLogin(email, password);
        if (!result.ok) {
          setAuthError(result.error);
          return false;
        }
        setStoredDotnetToken(result.data.token);
        await syncDotnetUserState(result.data.user);
        return true;
      } finally {
        setIsSigningIn(false);
      }
    },
    [syncDotnetUserState]
  );

  const registerWithEmail = useCallback(
    async (fullName: string, email: string, password: string, referralCode?: string) => {
      setIsSigningIn(true);
      setAuthError(null);
      try {
        const result = await dotnetRegister(fullName, email, password, referralCode);
        if (!result.ok) {
          setAuthError(result.error);
          return false;
        }
        setStoredDotnetToken(result.data.token);
        await syncDotnetUserState(result.data.user);
        return true;
      } finally {
        setIsSigningIn(false);
      }
    },
    [syncDotnetUserState]
  );

  const signOutUser = useCallback(async () => {
    if (IS_DOTNET_MODE) {
      setStoredDotnetToken(null);
      setUser(null);
      setDotnetAdminFlag(false);
      setProfile(null);
      setSavedTerms([]);
      setSavedAnalyses([]);
      setSavedPetitions([]);
      setMyUpgradeRequests([]);
      setAdminUsers([]);
      setAdminUpgradeRequests([]);
      setAdminUsageLogs([]);
      return;
    }
    await signOut(auth);
  }, []);

  const updatePreferredBranch = useCallback(
    async (branch: BranchFilter) => {
      if (!user) return;
      if (IS_DOTNET_MODE) {
        const updated = await dotnetUpdatePreferences(branch);
        if (updated) {
          setProfile(mapDotnetUserToProfile(updated));
        }
        return;
      }
      const path = `users/${user.uid}`;
      try {
        await ensureUserProfile(user);
        const displayName = clampStr(
          profile?.displayName || user.displayName || user.email?.split('@')[0],
          120,
          'کاربر حقوقی'
        );
        await updateDoc(doc(db, 'users', user.uid), {
          displayName,
          preferredBranch: branch,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, profile, ensureUserProfile]
  );

  const consumeAiCredit = useCallback(
    async (
      feature: 'analyze' | 'compare' | 'petition' | 'clause' = 'analyze',
      querySummary = 'درخواست دستیار هوشمند',
      cost: 1 | 2 = 1
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!user) {
        return { ok: false, error: 'برای استفاده از سرویس هوشمند لطفاً ابتدا وارد حساب کاربری شوید.' };
      }
      if (IS_DOTNET_MODE) {
        const result = await dotnetConsumeCredit(feature, querySummary, cost);
        if (result.ok) {
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  creditsRemaining: result.creditsRemaining ?? Math.max(0, prev.creditsRemaining - cost),
                  creditsUsed: result.creditsUsed ?? prev.creditsUsed + cost,
                }
              : prev
          );
        }
        return { ok: result.ok, error: result.error };
      }
      const path = `users/${user.uid}`;
      try {
        await ensureUserProfile(user);
        const snap = await getDoc(doc(db, 'users', user.uid));
        const data = snap.data() as UserProfileRecord | undefined;
        const remaining = data?.creditsRemaining ?? 0;
        const used = data?.creditsUsed ?? 0;

        if (remaining < cost) {
          return {
            ok: false,
            error:
              cost === 2 && remaining === 1
                ? 'برای تنظیم دادخواست کامل حداقل ۲ اعتبار نیاز است (اعتبار شما: ۱). لطفاً اشتراک یا بسته اعتباری تهیه کنید.'
                : 'اعتبار هوش مصنوعی شما به پایان رسیده است. از بخش حساب کاربری بسته اعتباری یا اشتراک پرو تهیه کنید.',
          };
        }

        await updateDoc(doc(db, 'users', user.uid), {
          creditsRemaining: remaining - cost,
          creditsUsed: used + cost,
          updatedAt: serverTimestamp(),
        });

        const logId = toSafeDocId('log', `${user.uid}-${Date.now()}`);
        const logPath = `aiUsageLogs/${logId}`;
        try {
          await setDoc(doc(db, 'aiUsageLogs', logId), {
            logId,
            userId: user.uid,
            userDisplayName: clampStr(data?.displayName || user.displayName, 120, 'کاربر حقوقی'),
            feature,
            querySummary: clampStr(querySummary, 250, 'درخواست هوشمند'),
            creditsDeducted: cost,
            createdAt: serverTimestamp(),
          });
        } catch (logErr) {
          handleFirestoreError(logErr, OperationType.CREATE, logPath);
        }

        return { ok: true };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, ensureUserProfile]
  );

  const requestPackageUpgrade = useCallback(
    async (pkg: SubscriptionPackage, paymentRef = '') => {
      if (!user) return false;
      if (IS_DOTNET_MODE) {
        const created = await dotnetCreateUpgradeRequest(pkg, paymentRef);
        if (created) {
          setMyUpgradeRequests((prev) => [created, ...prev]);
          return true;
        }
        return false;
      }
      const requestId = toSafeDocId('subreq', `${user.uid}-${Date.now()}`);
      const reqPath = `subscriptionRequests/${requestId}`;
      try {
        await ensureUserProfile(user);
        const displayName = clampStr(
          profile?.displayName || user.displayName || user.email?.split('@')[0],
          120,
          'کاربر حقوقی'
        );
        await setDoc(doc(db, 'subscriptionRequests', requestId), {
          requestId,
          userId: user.uid,
          userDisplayName: displayName,
          targetPlan: pkg.targetPlan,
          creditsRequested: Math.max(1, Math.min(10000, Math.floor(pkg.credits))),
          packageCode: clampStr(pkg.code, 40, 'pro-monthly'),
          packageTitle: clampStr(pkg.titleFa, 120, 'اشتراک حرفه‌ای'),
          amountToman: Math.max(0, Math.floor(pkg.priceToman)),
          paymentRef: clampStr(paymentRef, 100),
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, reqPath);
      }
    },
    [user, profile, ensureUserProfile]
  );

  const adminUpdateUserSubscription = useCallback(
    async (
      targetUid: string,
      updates: {
        plan: AccountPlan;
        creditsRemaining: number;
        subscriptionStatus: SubscriptionStatus;
      }
    ) => {
      if (!user || !isAdmin) return false;
      if (IS_DOTNET_MODE) {
        const ok = await dotnetAdminUpdateUserSubscription(targetUid, updates);
        if (ok) {
          const snap = await dotnetFetchAdminSnapshot();
          setAdminUsers(snap.users);
          setAdminUpgradeRequests(snap.upgradeRequests);
          setAdminUsageLogs(snap.usageLogs);
        }
        return ok;
      }
      const path = `users/${targetUid}`;
      try {
        await updateDoc(doc(db, 'users', targetUid), {
          plan: updates.plan,
          creditsRemaining: Math.max(0, Math.min(100000, Math.floor(updates.creditsRemaining))),
          subscriptionStatus: updates.subscriptionStatus,
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin]
  );

  const adminResolveUpgradeRequest = useCallback(
    async (request: SubscriptionRequestRecord, decision: 'approved' | 'rejected') => {
      if (!user || !isAdmin) return false;
      if (IS_DOTNET_MODE) {
        const ok = await dotnetAdminResolveUpgradeRequest(request.requestId, decision);
        if (ok) {
          const snap = await dotnetFetchAdminSnapshot();
          setAdminUsers(snap.users);
          setAdminUpgradeRequests(snap.upgradeRequests);
          setAdminUsageLogs(snap.usageLogs);
        }
        return ok;
      }
      const reqPath = `subscriptionRequests/${request.requestId}`;
      try {
        if (decision === 'approved') {
          const targetSnap = await getDoc(doc(db, 'users', request.userId));
          const targetData = targetSnap.data() as UserProfileRecord | undefined;
          const currentCredits = targetData?.creditsRemaining ?? 0;
          const nextPlan: AccountPlan =
            request.targetPlan === 'pro' || request.targetPlan === 'team'
              ? 'pro'
              : targetData?.plan ?? 'free';

          await updateDoc(doc(db, 'users', request.userId), {
            plan: nextPlan,
            creditsRemaining: Math.min(100000, currentCredits + request.creditsRequested),
            subscriptionStatus: 'active',
            updatedAt: serverTimestamp(),
          });
        }
        await updateDoc(doc(db, 'subscriptionRequests', request.requestId), {
          status: decision,
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, reqPath);
      }
    },
    [user, isAdmin]
  );

  const saveTermBookmark = useCallback(
    async (
      term: Pick<LegalTerm, 'id' | 'titleFa' | 'titleEn' | 'branch' | 'definitionFa' | 'legalBasis'> & {
        source?: 'glossary' | 'ai';
      },
      note = '',
      mastery: 'learning' | 'mastered' = 'learning'
    ) => {
      if (!user) return false;
      const safeId = /^[a-zA-Z0-9_-]+$/.test(term.id)
        ? term.id.slice(0, 100)
        : toSafeDocId('term', term.titleFa);
      if (IS_DOTNET_MODE) {
        const saved = await dotnetSaveTermBookmark({ ...term, id: safeId }, note, mastery);
        if (!saved) return false;
        setSavedTerms((prev) => [saved, ...prev.filter((item) => item.termId !== saved.termId)]);
        return true;
      }
      const docPath = `users/${user.uid}/savedTerms/${safeId}`;

      try {
        await ensureUserProfile(user);
        const termRef = doc(db, 'users', user.uid, 'savedTerms', safeId);
        const existingSnap = await getDoc(termRef);

        if (existingSnap.exists()) {
          await updateDoc(termRef, {
            note: clampStr(note, 2000),
            mastery,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(termRef, {
            termId: safeId,
            userId: user.uid,
            titleFa: clampStr(term.titleFa, 150, 'اصطلاح حقوقی'),
            titleEn: clampStr(term.titleEn, 150),
            branch: normalizeBranch(term.branch),
            definitionFa: clampStr(term.definitionFa, 2000, 'تعریف ثبت‌شده'),
            legalBasis: clampStr(term.legalBasis, 300),
            note: clampStr(note, 2000),
            mastery,
            source: term.source ?? 'glossary',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, docPath);
      }
    },
    [user, ensureUserProfile]
  );

  const updateTermNoteAndMastery = useCallback(
    async (termId: string, note: string, mastery: 'learning' | 'mastered') => {
      if (!user) return false;
      if (IS_DOTNET_MODE) {
        const updated = await dotnetUpdateTermNote(termId, note, mastery);
        if (!updated) return false;
        setSavedTerms((prev) => prev.map((item) => (item.termId === termId ? updated : item)));
        return true;
      }
      const docPath = `users/${user.uid}/savedTerms/${termId}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'savedTerms', termId), {
          note: clampStr(note, 2000),
          mastery,
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      }
    },
    [user]
  );

  const removeTermBookmark = useCallback(
    async (termId: string) => {
      if (!user) return false;
      if (IS_DOTNET_MODE) {
        const ok = await dotnetRemoveTermBookmark(termId);
        if (ok) setSavedTerms((prev) => prev.filter((item) => item.termId !== termId));
        return ok;
      }
      const docPath = `users/${user.uid}/savedTerms/${termId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'savedTerms', termId));
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
    },
    [user]
  );

  const saveAiAnalysis = useCallback(
    async (analysis: AiAnalysisResult) => {
      if (!user) return false;
      const analysisId = toSafeDocId('ai', `${analysis.mode}-${analysis.query}`);
      if (IS_DOTNET_MODE) {
        const saved = await dotnetSaveAiAnalysis(analysisId, analysis);
        if (!saved) return false;
        setSavedAnalyses((prev) => [
          saved,
          ...prev.filter((item) => item.analysisId !== saved.analysisId),
        ]);
        return true;
      }
      const docPath = `users/${user.uid}/aiAnalyses/${analysisId}`;

      try {
        await ensureUserProfile(user);
        const safeExamples = (analysis.examples || [])
          .map((item) => clampStr(item, 1000))
          .filter(Boolean)
          .slice(0, 5);
        if (safeExamples.length === 0) {
          safeExamples.push(clampStr(analysis.summary, 1000, 'مثال حقوقی ثبت‌شده'));
        }

        const safeComparisons = (analysis.comparisonPoints || [])
          .map((item) => clampStr(item, 1000))
          .filter(Boolean)
          .slice(0, 6);

        await setDoc(doc(db, 'users', user.uid, 'aiAnalyses', analysisId), {
          analysisId,
          userId: user.uid,
          mode: analysis.mode,
          query: clampStr(analysis.query, 250, 'تحلیل حقوقی'),
          titleEn: clampStr(analysis.titleEn, 150),
          branchLabel: clampStr(analysis.branchLabel, 80, 'حقوق عمومی و خصوصی'),
          summary: clampStr(analysis.summary, 3000, 'خلاصه تحلیل'),
          examples: safeExamples,
          comparisonPoints: safeComparisons,
          legalBasis: clampStr(analysis.legalBasis, 300),
          createdAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, docPath);
      }
    },
    [user, ensureUserProfile]
  );

  const removeAiAnalysis = useCallback(
    async (analysisId: string) => {
      if (!user) return false;
      if (IS_DOTNET_MODE) {
        const ok = await dotnetRemoveAiAnalysis(analysisId);
        if (ok) setSavedAnalyses((prev) => prev.filter((item) => item.analysisId !== analysisId));
        return ok;
      }
      const docPath = `users/${user.uid}/aiAnalyses/${analysisId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'aiAnalyses', analysisId));
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
    },
    [user]
  );

  const savePetitionDraft = useCallback(
    async (draft: PetitionDraftResult | ContractClauseResult) => {
      if (!user) return false;
      if (IS_DOTNET_MODE) {
        const saved = await dotnetSavePetitionDraft(draft);
        if (!saved) return false;
        setSavedPetitions((prev) => [saved, ...prev]);
        return true;
      }
      const titleKey =
        draft.kind === 'petition' ? draft.subjectTitle : draft.clauseTitleFa;
      const petitionId = toSafeDocId(draft.kind === 'petition' ? 'pet' : 'cls', `${titleKey}-${Date.now()}`);
      const docPath = `users/${user.uid}/petitions/${petitionId}`;

      try {
        await ensureUserProfile(user);
        if (draft.kind === 'petition') {
          await setDoc(doc(db, 'users', user.uid, 'petitions', petitionId), {
            petitionId,
            userId: user.uid,
            kind: 'petition',
            documentType: clampStr(draft.documentType, 80, 'دادخواست'),
            courtOrContext: clampStr(draft.courtTitle, 150, 'دادگاه عمومی'),
            subjectTitle: clampStr(draft.subjectTitle, 250, 'خواسته'),
            evidenceList: (draft.evidenceList || []).map((e) => clampStr(e, 500)).filter(Boolean).slice(0, 12),
            bodyText: clampStr(draft.bodyText, 12000, 'متن دادخواست'),
            secondaryText: clampStr(draft.claimValuation, 8000),
            proceduralWarnings: (draft.proceduralWarnings || []).map((w) => clampStr(w, 600)).filter(Boolean).slice(0, 10),
            createdAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', user.uid, 'petitions', petitionId), {
            petitionId,
            userId: user.uid,
            kind: 'clause',
            documentType: 'بند قراردادی دوزبانه',
            courtOrContext: clampStr(draft.contractContext, 150, 'قرارداد'),
            subjectTitle: clampStr(`${draft.clauseTitleFa} (${draft.clauseTitleEn})`, 250, 'بند قراردادی'),
            evidenceList: [],
            bodyText: clampStr(draft.clauseTextFa, 12000, 'متن فارسی بند'),
            secondaryText: clampStr(draft.clauseTextEn, 8000, ''),
            proceduralWarnings: (draft.riskNotes || []).map((r) => clampStr(r, 600)).filter(Boolean).slice(0, 10),
            createdAt: serverTimestamp(),
          });
        }
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, docPath);
      }
    },
    [user, ensureUserProfile]
  );

  const removePetitionDraft = useCallback(
    async (petitionId: string) => {
      if (!user) return false;
      if (IS_DOTNET_MODE) {
        const ok = await dotnetRemovePetitionDraft(petitionId);
        if (ok) setSavedPetitions((prev) => prev.filter((item) => item.petitionId !== petitionId));
        return ok;
      }
      const docPath = `users/${user.uid}/petitions/${petitionId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'petitions', petitionId));
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
    },
    [user]
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <FirebaseContext.Provider
      value={{
        backendMode: BACKEND_MODE,
        user,
        isAdmin,
        authReady,
        isSigningIn,
        authError,
        profile,
        savedTerms,
        savedAnalyses,
        savedPetitions,
        myUpgradeRequests,
        adminUsers,
        adminUpgradeRequests,
        adminUsageLogs,
        cloudTerms,
        allTerms,
        cloudTermsLoading,
        refreshCloudTerms,
        adminBulkImportTerms,
        adminDeleteCloudTerm,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        signOutUser,
        updatePreferredBranch,
        consumeAiCredit,
        requestPackageUpgrade,
        adminUpdateUserSubscription,
        adminResolveUpgradeRequest,
        saveTermBookmark,
        updateTermNoteAndMastery,
        removeTermBookmark,
        saveAiAnalysis,
        removeAiAnalysis,
        savePetitionDraft,
        removePetitionDraft,
        clearAuthError,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
