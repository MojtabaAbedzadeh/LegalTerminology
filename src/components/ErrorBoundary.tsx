import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'خطای غیرمنتظره‌ای رخ داد.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('App ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-dvh bg-[#FAF7F0] dark:bg-[#0B1424] text-[#13294B] dark:text-[#F5EFE4] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-6 text-center shadow-sm">
            <h2 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
              اختلال موقت در اجرای صفحه
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#5C6470] dark:text-[#A9B5C7]">
              در ارتباط یا پردازش داده‌های ابری مشکلی پیش آمد. با بارگذاری مجدد صفحه، برنامه به حالت عادی بازمی‌گردد.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] transition-colors"
            >
              بارگذاری مجدد
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
