import { Component, type ReactNode } from 'react'
import { showFatal } from '../fatal'

/** Si un écran plante, on affiche l'erreur au lieu d'une page blanche. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    showFatal(error, 'affichage')
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}
