import { useState, useEffect, useRef, useCallback } from 'react'

// Tamil Unicode block
const TAMIL_RANGE = /[\u0B80-\u0BFF]/

/**
 * Detect language from text content.
 * Returns 'ta' if Tamil characters are present, otherwise 'en'.
 */
function detectLanguage(text) {
  return TAMIL_RANGE.test(text) ? 'ta' : 'en'
}

/**
 * Strip markdown / URLs from text before speaking.
 */
function stripMarkdown(text) {
  return text
    .replace(/#{1,6}\s/g, '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/`[^`]+`/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export function useSpeech({ onTranscript, onListeningChange, onSpeakingChange } = {}) {
  const [isListening,  setIsListening]  = useState(false)
  const [isSpeaking,   setIsSpeaking]   = useState(false)
  const [isMuted,      setIsMuted]      = useState(false)
  const [supported,    setSupported]    = useState(false)
  const [languageMode, setLanguageMode] = useState('en')   // 'en' | 'ta' | 'auto'
  const [tamilAvailable, setTamilAvailable] = useState(false)

  const recognitionRef = useRef(null)
  const synthRef       = useRef(null)
  const utteranceRef   = useRef(null)
  const voicesRef      = useRef({ en: null, ta: null })

  // ── Load & cache voices ───────────────────────────────────────────────────
  const loadVoices = useCallback(() => {
    const voices = window.speechSynthesis?.getVoices() || []
    const taVoice = voices.find(v => v.lang.startsWith('ta'))
    const enVoice =
      voices.find(v => v.lang === 'en-US') ||
      voices.find(v => v.lang.startsWith('en')) ||
      voices[0] || null

    voicesRef.current = { en: enVoice, ta: taVoice || null }
    if (taVoice) setTamilAvailable(true)
  }, [])

  useEffect(() => {
    synthRef.current = window.speechSynthesis

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (SpeechRecognition) {
      setSupported(true)
      recognitionRef.current = new SpeechRecognition()
      recognitionRef.current.continuous     = false
      recognitionRef.current.interimResults = true
      recognitionRef.current.lang           = 'en-US'

      recognitionRef.current.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map(r => r[0].transcript)
          .join('')
        if (event.results[event.results.length - 1].isFinal) {
          onTranscript?.(transcript)
        }
      }
      recognitionRef.current.onend   = () => { setIsListening(false); onListeningChange?.(false) }
      recognitionRef.current.onerror = () => { setIsListening(false); onListeningChange?.(false) }
    }

    // Voices may load asynchronously
    loadVoices()
    if (window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = loadVoices
    }

    return () => {
      recognitionRef.current?.abort()
      synthRef.current?.cancel()
    }
  }, [loadVoices, onTranscript, onListeningChange])

  // ── Listening controls ────────────────────────────────────────────────────
  const startListening = useCallback(() => {
    if (!supported || isListening) return
    synthRef.current?.cancel()

    // Set recognition language based on current mode
    if (recognitionRef.current) {
      recognitionRef.current.lang = languageMode === 'ta' ? 'ta-IN' : 'en-US'
    }

    setIsListening(true)
    onListeningChange?.(true)
    try {
      recognitionRef.current?.start()
    } catch {
      setIsListening(false)
      onListeningChange?.(false)
    }
  }, [supported, isListening, languageMode, onListeningChange])

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop()
    setIsListening(false)
    onListeningChange?.(false)
  }, [onListeningChange])

  // ── Speak ─────────────────────────────────────────────────────────────────
  const speak = useCallback((text) => {
    if (isMuted || !text) return

    const clean = stripMarkdown(text).slice(0, 600)
    if (!clean) return

    synthRef.current?.cancel()

    const utterance = new SpeechSynthesisUtterance(clean)
    utterance.rate   = 1.0
    utterance.pitch  = 1.1
    utterance.volume = 1.0

    // Choose voice by mode or auto-detect
    let targetLang = languageMode
    if (targetLang === 'auto') targetLang = detectLanguage(clean)

    if (targetLang === 'ta' && voicesRef.current.ta) {
      utterance.voice = voicesRef.current.ta
      utterance.lang  = 'ta-IN'
    } else {
      if (voicesRef.current.en) utterance.voice = voicesRef.current.en
      utterance.lang  = 'en-US'
      // If Tamil mode was requested but no Tamil voice, log graceful fallback
      if (targetLang === 'ta') {
        console.warn('[useSpeech] Tamil voice not available on this device. Falling back to English.')
      }
    }

    utterance.onstart = () => { setIsSpeaking(true);  onSpeakingChange?.(true)  }
    utterance.onend   = () => { setIsSpeaking(false); onSpeakingChange?.(false) }
    utterance.onerror = () => { setIsSpeaking(false); onSpeakingChange?.(false) }

    utteranceRef.current = utterance
    synthRef.current?.speak(utterance)
  }, [isMuted, languageMode, onSpeakingChange])

  const stopSpeaking = useCallback(() => {
    synthRef.current?.cancel()
    setIsSpeaking(false)
    onSpeakingChange?.(false)
  }, [onSpeakingChange])

  const toggleMute = useCallback(() => {
    setIsMuted(prev => {
      if (!prev) synthRef.current?.cancel()
      return !prev
    })
  }, [])

  const setLanguage = useCallback((lang) => {
    // lang: 'en' | 'ta' | 'auto'
    setLanguageMode(lang)
    if (recognitionRef.current) {
      recognitionRef.current.lang = lang === 'ta' ? 'ta-IN' : 'en-US'
    }
  }, [])

  return {
    isListening,
    isSpeaking,
    isMuted,
    supported,
    languageMode,
    tamilAvailable,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    toggleMute,
    setLanguage,
  }
}
