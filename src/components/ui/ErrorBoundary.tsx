import { AlertTriangle, Home, RotateCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Intentionally suppress raw stack traces and internal error details from user UI.
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false });
    window.location.assign('/');
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-screen bg-surface-subtle text-ink-primary flex items-center justify-center p-6"
        >
          <div className="w-full max-w-md rounded-2xl border border-border-hairline bg-surface-canvas p-8 text-center shadow-sm space-y-5">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-semantic-danger/10 text-semantic-danger">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <h1 className="font-display text-xl font-bold text-ink-primary">
                Something went wrong
              </h1>
              <p className="text-sm leading-relaxed text-ink-secondary">
                An unexpected display error occurred. Your saved startup data is safe—please reload
                the page to continue.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-medium text-white hover:bg-brand-primary-hover transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
                Reload Page
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border-hairline bg-surface-canvas px-5 text-sm font-medium text-ink-primary hover:bg-surface-subtle transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              >
                <Home className="h-4 w-4" aria-hidden="true" />
                Go Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
