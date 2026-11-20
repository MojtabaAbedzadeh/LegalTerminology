import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  Calculator,
  FileSignature,
  LogIn,
  ShieldCheck,
  Sparkles,
  User,
  WifiOff,
} from 'lucide-react';
import { AccountView } from './components/AccountView';
import { AdminPortal } from './components/AdminPortal';
import { AIAssistantView } from './components/AIAssistantView';
import { BookmarksView } from './components/BookmarksView';
import { GlossaryView } from './components/GlossaryView';
import { LegalCalculatorsView } from './components/LegalCalculatorsView';
import { PetitionStudioView } from './components/PetitionStudioView';
import { PWAStatusBanner } from './components/PWAStatusBanner';
import { useFirebase } from './context/FirebaseContext';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useTheme } from './hooks/useTheme';
import { LegalTerm } from './types/legal';

type AppTab = 'glossary' | 'calculators' | 'petition' | 'ai' | 'bookmarks' | 'account';
type PortalMode = 'app' | 'admin';

const NAV_ITEMS: {
  id: AppTab;
  desktopLabel: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'glossary', desktopLabel: 'واژه‌نامه جامع', mobileLabel: 'واژه‌نامه', icon: BookOpen },
  { id: 'calculators', desktopLabel: 'محاسبه‌گر حقوقی', mobileLabel: 'محاسبه‌گر', icon: Calculator },
  { id: 'petition', desktopLabel: 'تنظیم دادخواست', mobileLabel: 'دادخواست', icon: FileSignature },
  { id: 'ai', desktopLabel: 'دستیار هوشمند', mobileLabel: 'دستیار', icon: Sparkles },
  { id: 'bookmarks', desktopLabel: 'استودیو مطالعه', mobileLabel: 'مطالعه', icon: Bookmark },
];

export default function App() {
  const { user, isAdmin, isSigningIn } = useFirebase();
  const isOnline = useOnlineStatus();
  const { theme, setTheme } = useTheme();

  const [portalMode, setPortalMode] = useState<PortalMode>('app');
  const [activeTab, setActiveTab] = useState<AppTab>('glossary');
  const [selectedTerm, setSelectedTerm] = useState<LegalTerm | null>(null);
  const [aiInitialQuery, setAiInitialQuery] = useState<string>('');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Capture referral code from ?ref=CODE URL parameter
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const rawRef = url.searchParams.get('ref');
      if (rawRef) {
        const cleanRef = rawRef
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 24);
        if (cleanRef.length >= 4) {
          localStorage.setItem('pending_referral_code', cleanRef);
          showToast(`کد دعوت ${cleanRef} ذخیره شد؛ در بخش حساب کاربری ثبت و نهایی کنید.`);
        }
        url.searchParams.delete('ref');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // Ignore URL parsing errors
    }
  }, [showToast]);

  // If user signs out or loses admin status, return to regular app shell
  useEffect(() => {
    if (portalMode === 'admin' && !isAdmin) {
      setPortalMode('app');
    }
  }, [portalMode, isAdmin]);

  const handleJumpToAi = (queryText: string) => {
    setAiInitialQuery(queryText);
    setActiveTab('ai');
  };

  const handleOpenGlossaryTerm = (term: LegalTerm) => {
    setSelectedTerm(term);
    setActiveTab('glossary');
  };

  if (portalMode === 'admin' && isAdmin) {
    return (
      <>
        <AdminPortal
          theme={theme}
          onChangeTheme={setTheme}
          onExitAdmin={() => setPortalMode('app')}
          onToast={showToast}
        />
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium shadow-md whitespace-nowrap"
          >
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div
      dir="rtl"
      className="min-h-dvh bg-[#FAF7F0] dark:bg-[#0B1424] text-[#13294B] dark:text-[#F5EFE4] flex flex-col transition-colors"
    >
      {/* Compact Sticky Top Bar (3-Zone Contract) */}
      <header className="sticky top-0 z-30 h-14 bg-[#FAF7F0]/90 dark:bg-[#0B1424]/90 backdrop-blur-md border-b border-[#E5DDD0] dark:border-[#243550]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-6">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('glossary')}
            className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4] whitespace-nowrap shrink-0 min-h-[44px] flex items-center"
          >
            ترمینولوژی حقوق
          </button>

          {/* Zone 2: Desktop Single-Line Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6" aria-label="ناوبری اصلی">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`min-h-[44px] text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-[#13294B] dark:text-[#F5EFE4] border-[#B48A3E]'
                      : 'text-[#5C6470] dark:text-[#A9B5C7] border-transparent hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
                  }`}
                >
                  {item.desktopLabel}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Contextual Action (or Admin Switch + Account) */}
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setPortalMode('admin')}
                className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#B48A3E] dark:text-[#0B1424]" />
                <span className="hidden sm:inline">پنل مدیریت</span>
              </button>
            )}

            {user ? (
              <button
                type="button"
                onClick={() => setActiveTab('account')}
                className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
                <span className="max-w-[100px] truncate">
                  {user.displayName || 'حساب من'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('account')}
                className={`min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'account'
                    ? 'bg-[#B48A3E] text-[#0B1424]'
                    : 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D]'
                }`}
              >
                <LogIn
                  className={`w-3.5 h-3.5 ${
                    activeTab === 'account' ? 'text-[#0B1424]' : 'text-[#B48A3E] dark:text-[#0B1424]'
                  }`}
                />
                <span>{isSigningIn ? 'در حال اتصال...' : 'ورود / حساب'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Scrollable Viewport */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-12">
        <PWAStatusBanner onToast={showToast} />

        {!isOnline && (
          <div className="mb-4 rounded-2xl border border-[#D8C39A] dark:border-[#6B5427] bg-[#FBF5E8] dark:bg-[#231D11] px-4 py-2.5 flex items-center gap-2 text-xs text-[#6E5119] dark:text-[#E8C884]">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>حالت آفلاین — واژه‌نامه جامع، محاسبه‌گرهای حقوقی، پوشه پرونده‌ها و استودیو مطالعه در دسترس هستند؛ دستیار هوشمند و همگام‌سازی ابری نیازمند اینترنت است.</span>
          </div>
        )}

        {activeTab === 'glossary' && (
          <GlossaryView
            selectedTerm={selectedTerm}
            onSelectTerm={setSelectedTerm}
            onJumpToAi={handleJumpToAi}
            onToast={showToast}
          />
        )}

        {activeTab === 'calculators' && (
          <LegalCalculatorsView onToast={showToast} />
        )}

        {activeTab === 'petition' && (
          <PetitionStudioView
            onGoToAccount={() => setActiveTab('account')}
            onToast={showToast}
          />
        )}

        {activeTab === 'ai' && (
          <AIAssistantView
            initialQuery={aiInitialQuery}
            onClearInitialQuery={() => setAiInitialQuery('')}
            onGoToAccount={() => setActiveTab('account')}
            onOpenGlossaryTerm={handleOpenGlossaryTerm}
            onGoToPetition={() => setActiveTab('petition')}
            onToast={showToast}
          />
        )}

        {activeTab === 'bookmarks' && (
          <BookmarksView
            onOpenGlossaryTerm={handleOpenGlossaryTerm}
            onToast={showToast}
          />
        )}

        {activeTab === 'account' && (
          <AccountView
            theme={theme}
            onChangeTheme={setTheme}
            onEnterAdminPortal={isAdmin ? () => setPortalMode('admin') : undefined}
            onToast={showToast}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (Thumb Zone Anchor) */}
      <nav
        aria-label="منوی پایین موبایل"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FAF7F0]/95 dark:bg-[#0B1424]/95 backdrop-blur-md border-t border-[#E5DDD0] dark:border-[#243550] pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-[#13294B] dark:text-[#F5EFE4]'
                    : 'text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
                }`}
              >
                <Icon
                  className={`w-[21px] h-[21px] ${
                    active ? 'text-[#B48A3E] dark:text-[#D4A95A]' : 'text-[#5C6470] dark:text-[#A9B5C7]'
                  }`}
                />
                <span
                  className={`text-[11px] tracking-tight whitespace-nowrap ${
                    active ? 'font-semibold text-[#13294B] dark:text-[#F5EFE4]' : 'font-medium'
                  }`}
                >
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Non-intrusive Action Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium shadow-md whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
