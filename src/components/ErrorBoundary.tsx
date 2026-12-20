import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Intentionally omit logging private state or secrets
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF7F2] px-6 text-center text-[#1C1917]">
          <h1 className="font-display text-3xl font-semibold">Something went wrong at the post desk</h1>
          <p className="mt-3 max-w-md text-sm text-[#57534E]">
            We hit an unexpected rendering error. Your saved deliveries remain safe on the server.
          </p>
          <button
            type="button"
            onClick={() => window.location.assign('/')}
            className="mt-6 rounded-lg bg-[#8B1E24] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-[#70161B]"
          >
            Return to Post Office
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
