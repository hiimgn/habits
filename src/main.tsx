import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

interface BoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App render error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-dvh flex flex-col items-center justify-center gap-3 p-6 bg-[var(--bg-app)] text-[var(--text-primary)] text-center">
          <p className="text-sm font-semibold">Đã xảy ra lỗi hiển thị</p>
          <p className="text-xs text-[var(--text-muted)] max-w-sm break-words">
            {this.state.error.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-9 px-4 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] text-xs font-semibold cursor-pointer"
          >
            Tải lại ứng dụng
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Native-app feel: suppress the long-press context menu on touch devices,
// except inside editable fields or opt-in `.select-text` content.
if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
  document.addEventListener('contextmenu', (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, [contenteditable="true"], .select-text')) return;
    e.preventDefault();
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);
