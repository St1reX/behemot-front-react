import { useEffect } from 'react'
import { useBlocker } from 'react-router'

export function useBlockNavigation(blocked: boolean) {
  const blocker = useBlocker(blocked)

  useEffect(() => {
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])

  useEffect(() => {
    if (!blocked) return

    const preventUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [blocked])
}
