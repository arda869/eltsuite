import { Component, type ReactNode } from 'react';
import { tellFault } from '../../lib/faults';

// If part of the call's screen inside a lesson stops, only that part goes: the call itself lives
// outside the page (lib/callEngine), and its own window takes over.
export class Safe extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.error('The call inside the lesson stopped', e);
    tellFault('part', e);
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
