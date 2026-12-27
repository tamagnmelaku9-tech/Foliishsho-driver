import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let readable = 'Something went wrong while loading your fuel queue data.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.operationType) {
        readable = `Could not complete ${parsed.operationType} on ${parsed.path || 'database'}. ${parsed.error || ''}`;
      }
    } catch {
      if (error.message && error.message.length < 180) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-white text-[#111111] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#F4F4F5] border border-[#E6E6EA] rounded-[28px] p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#111111]">
              <div className="w-10 h-10 rounded-full bg-[#FFD400] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-[#111111]" aria-hidden="true" />
              </div>
              <h1 className="text-lg font-bold text-[#111111]">Unable to display view</h1>
            </div>
            <p className="text-sm text-[#52525B] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 rounded-full bg-[#FFD400] text-[#111111] font-bold text-sm hover:bg-[#F5C700] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Try again
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
