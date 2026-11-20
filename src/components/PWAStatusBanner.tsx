import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAStatusBannerProps {
  onToast: (msg: string) => void;
}

export const PWAStatusBanner: React.FC<PWAStatusBannerProps> = ({ onToast }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissedInstall, setDismissedInstall] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('pwa_install_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    const onNeedRefresh = () => setUpdateAvailable(true);
    window.addEventListener('pwa:need-refresh', onNeedRefresh);
    return () => window.removeEventListener('pwa:need-refresh', onNeedRefresh);
  }, []);

  const handleDismiss = () => {
    setDismissedInstall(true);
    try {
      window.sessionStorage.setItem('pwa_install_dismissed', '1');
    } catch {
      // Ignore
    }
  };

  const handleApplyUpdate = () => {
    window.dispatchEvent(new CustomEvent('pwa:apply-update'));
    onToast('در حال بروزرسانی به نسخه جدید...');
  };

  if (updateAvailable) {
    return (
      <div className="mb-4 rounded-2xl border border-[#B48A3E]/60 bg-white dark:bg-[#132238] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#13294B] dark:text-[#F5EFE4]">
          <RefreshCw className="w-4 h-4 text-[#B48A3E] shrink-0" />
          <span>نسخه جدید سامانه ترمینولوژی حقوق آماده است. برای دریافت آخرین امکانات بروزرسانی کنید.</span>
        </div>
        <button
          type="button"
          onClick={handleApplyUpdate}
          className="min-h-[38px] px-4 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-semibold whitespace-nowrap shrink-0"
        >
          بروزرسانی فوری
        </button>
      </div>
    );
  }

  if (isInstalled || dismissedInstall) return null;
  if (!isInstallable && !isIOS) return null;

  return (
    <>
      <div className="mb-4 rounded-2xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Smartphone className="w-4 h-4 text-[#B48A3E] shrink-0" />
          <span className="text-xs text-[#13294B] dark:text-[#F5EFE4] leading-5">
            نصب اپلیکیشن روی دستگاه — دسترسی سریع و ۱۰۰٪ آفلاین به واژه‌نامه، محاسبه‌گرها، لایتنر و پرونده‌ها
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isInstallable ? (
            <button
              type="button"
              onClick={async () => {
                const ok = await install();
                if (ok) onToast('اپلیکیشن با موفقیت نصب شد.');
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>نصب اپلیکیشن</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>نصب در آیفون</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="بستن اعلان نصب"
            className="min-h-[38px] min-w-[38px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] flex items-center justify-center text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1E38]/55 backdrop-blur-xs p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
              نصب در آیفون و آیپد (Safari)
            </h3>
            <ol className="space-y-2 text-sm text-[#5C6470] dark:text-[#A9B5C7] list-decimal pr-5 leading-relaxed">
              <li>
                در نوار پایین مرورگر Safari دکمه اشتراک‌گذاری (<strong>Share</strong>) را لمس کنید.
              </li>
              <li>
                گزینه <strong>Add to Home Screen</strong> را انتخاب کرده و <strong>Add</strong> را بزنید.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium"
            >
              متوجه شدم
            </button>
          </div>
        </div>
      )}
    </>
  );
};
