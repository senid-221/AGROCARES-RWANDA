import React, { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangleIcon, RestartIcon } from "./UiIcons";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: "",
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "Something went wrong.",
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error("AgroCares ErrorBoundary caught:", error, errorInfo);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-cream text-ink flex items-center justify-center p-5">
          <div className="max-w-md w-full bg-ivory border border-sand-border rounded-3xl p-7 shadow-sm text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-[#FDE8E8] border border-[#E8A5A5] text-[#B42323] mx-auto flex items-center justify-center">
              <AlertTriangleIcon className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display font-bold text-xl sm:text-2xl text-ink">
                Unable to load page
              </h1>
              <p className="text-sm sm:text-base text-ink-muted">
                Please reload AgroCares to continue safely.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] sm:min-h-[50px] px-6 py-2.5 rounded-full bg-forest text-white font-display font-bold text-[15px] sm:text-base hover:bg-moss transition-colors cursor-pointer"
            >
              <RestartIcon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              <span>Reload App</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
