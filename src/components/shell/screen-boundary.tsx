import { Component, type ReactNode } from 'react'
import { Button } from '../ui/button'
import { returnFocus } from '../ui/focus'

type ScreenBoundaryProps = {
  children: ReactNode
  /** Called before the screen is drawn again, to let go of what may have made it throw. */
  onReload: () => void
}

/** Catches a screen that throws while rendering, so the sidebar stays (DESIGN 3.3). */
export class ScreenBoundary extends Component<ScreenBoundaryProps, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  // Draws the screen again, without loading the page: the sidebar and the answers of other chats go on.
  private reload = () => {
    this.props.onReload()
    // The button goes away with the failure, so the heading of the screen takes the focus (DESIGN 3.5).
    this.setState({ failed: false }, () => returnFocus(null, null))
  }

  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="screen-error" role="alert">
        <h1>Something went wrong</h1>
        <Button variant="primary" onClick={this.reload}>
          Reload
        </Button>
      </div>
    )
  }
}
