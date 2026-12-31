"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = {
  name: string;
  children: ReactNode;
  fallback?: ReactNode;
};

type State = { error: Error | null };

/** Keep optional COP panels from taking down the rest of the dashboard. */
export class FeatureErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`${this.props.name} failed`, error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div
          className="px-2 py-1 text-[10px] font-mono text-[var(--text-muted)]"
          role="status"
        >
          {this.props.name} unavailable
        </div>
      );
    }
    return this.props.children;
  }
}
