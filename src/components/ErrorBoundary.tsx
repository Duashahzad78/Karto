import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        readable = `${parsed.error}${parsed.path ? ` (${parsed.operationType} on ${parsed.path})` : ''}`;
      }
    } catch {
      // Keep raw error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('Karto ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F9F9F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E6E4DD] rounded-xl p-8">
            <p className="text-xs font-medium text-[#6B6A66] mb-2">Karto Marketplace</p>
            <h1 className="text-xl font-semibold text-[#141413] mb-3">
              Something interrupted your session
            </h1>
            <p className="text-sm text-[#575652] mb-6 leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-4 py-2.5 text-sm font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] transition-colors whitespace-nowrap"
            >
              Reload Marketplace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
