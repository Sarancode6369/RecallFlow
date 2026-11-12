import { useState, useCallback } from 'react'

export function useMIMO() {
  const [state, setState] = useState('idle')
  const [prevState, setPrevState] = useState('idle')

  const setMIMOState = useCallback((newState, duration = null) => {
    setState(prev => {
      setPrevState(prev)
      return newState
    })
    if (duration) {
      setTimeout(() => {
        setState(prev => (prev === newState ? 'idle' : prev))
      }, duration)
    }
  }, [])

  const resetToIdle = useCallback(() => {
    setState('idle')
  }, [])

  return { mimoState: state, setMIMOState, prevMIMOState: prevState, resetToIdle }
}
