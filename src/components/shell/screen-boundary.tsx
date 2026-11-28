import { Component, type ReactNode } from 'react'
import { reloadPage } from '../../lib/router'
import { Button } from '../ui/button'

/** Catches a screen that throws while rendering, so the sidebar stays (DESIGN 3.3). */
export class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="screen-error" role="alert">
        <h1>Something went wrong</h1>
        <Button variant="primary" onClick={reloadPage}>
          Reload
        </Button>
      </div>
    )
  }
}
