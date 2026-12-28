import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Cupid ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Something went wrong while syncing your data.';
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed?.error) friendly = parsed.error;
      } catch {
        friendly = this.state.errorMessage;
      }

      return (
        <div className="min-h-screen cupid-canvas flex items-center justify-center p-6">
          <div className="glass-panel rounded-3xl p-8 max-w-md w-full text-center space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mx-auto text-rose-400">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-xl font-bold text-[#f5f2fa]">
                Unable to load this screen
              </h1>
              <p className="text-sm text-[#a199b5] leading-relaxed break-words">
                {friendly}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rose-violet-gradient w-full min-h-[44px] rounded-2xl font-medium text-sm text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Cupid
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
