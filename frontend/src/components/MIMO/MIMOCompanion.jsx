import React, { useEffect, useRef, useState, useCallback } from 'react'
import './mimo.css'

const MIMO_EXPRESSIONS = {
  idle:      { eyeShape: 'happy',       mouthShape: 'smile',      glowColor: '#4f8ef7' },
  ready:     { eyeShape: 'happy',       mouthShape: 'smile',      glowColor: '#4f8ef7' },
  listening: { eyeShape: 'wide',        mouthShape: 'open-small', glowColor: '#4ade80' },
  typing:    { eyeShape: 'focused',     mouthShape: 'straight',   glowColor: '#7c5cbf' },
  thinking:  { eyeShape: 'thinking',    mouthShape: 'hmm',        glowColor: '#fbbf24' },
  searching: { eyeShape: 'searching',   mouthShape: 'smile',      glowColor: '#38bdf8' },
  speaking:  { eyeShape: 'happy',       mouthShape: 'speaking',   glowColor: '#4f8ef7' },
  responding:{ eyeShape: 'happy',       mouthShape: 'speaking',   glowColor: '#4f8ef7' },
  happy:     { eyeShape: 'happy-squint',mouthShape: 'wide-smile', glowColor: '#4ade80' },
  error:     { eyeShape: 'sad',         mouthShape: 'worried',    glowColor: '#f87171' },
  confused:  { eyeShape: 'confused',    mouthShape: 'squiggle',   glowColor: '#fbbf24' },
  walking:   { eyeShape: 'happy',       mouthShape: 'smile',      glowColor: '#4f8ef7' },
}

const STATE_LABELS = {
  idle:      'Ready to research',
  ready:     'Ready',
  listening: '🎤 Listening to you...',
  typing:    '✍️ Watching you type...',
  thinking:  '🧠 Analyzing & reasoning...',
  searching: '🌐 Searching Tavily Live Web...',
  speaking:  '🔊 Responding...',
  responding:'⚡ Formulating answer...',
  happy:     '✨ Research verified & cited!',
  error:     '⚠️ Notice: Attention needed',
  confused:  '🤔 Checking sources...',
  walking:   '🚶 Exploring...',
}

// States where MIMO stays put (no cursor-chasing)
const BUSY_STATES = new Set(['thinking','searching','listening','error','speaking','responding','happy','typing'])

export default function MIMOCompanion({ state = 'idle', statusMessage = null }) {
  // ── DOM refs ─────────────────────────────────────────────────────────────
  const wrapperRef         = useRef(null)   // outer position div (translateX/Y)
  const containerRef       = useRef(null)   // inner div (bounds for eye-tracking)
  const headGroupRef       = useRef(null)
  const leftEyeRef         = useRef(null)
  const rightEyeRef        = useRef(null)
  const leftCatchlightRef  = useRef(null)
  const rightCatchlightRef = useRef(null)
  const bodyGroupRef       = useRef(null)
  const leftArmRef         = useRef(null)
  const rightArmRef        = useRef(null)
  const leftHandRef        = useRef(null)
  const rightHandRef       = useRef(null)
  const leftLegRef         = useRef(null)
  const rightLegRef        = useRef(null)

  // ── Eye-tracking state (normalized -1..1) ────────────────────────────────
  const eyeCoordsRef    = useRef({ targetX: 0, targetY: 0, currentX: 0, currentY: 0 })
  const lastMoveTimeRef = useRef(Date.now())

  // ── Position / walking state (pure refs — no React re-renders) ───────────
  const posRef       = useRef({ x: 0, y: 0 })   // current rendered position
  const targetPosRef = useRef({ x: 0, y: 0 })   // cursor-mapped target
  const walkPhaseRef = useRef(0)
  const facingRef    = useRef(1)                 // 1 = right, -1 = left
  const isWalkingRef = useRef(false)

  const animFrameRef = useRef(null)

  // ── React state (only blink needs re-render) ─────────────────────────────
  const [isBlinking, setIsBlinking] = useState(false)
  const blinkTimerRef = useRef(null)

  const expr      = MIMO_EXPRESSIONS[state] || MIMO_EXPRESSIONS.idle
  const glowColor = expr.glowColor

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // ── 1. Blinking Loop ──────────────────────────────────────────────────────
  useEffect(() => {
    let mounted = true
    const scheduleBlink = () => {
      const delay = Math.random() * 3000 + 2500
      blinkTimerRef.current = setTimeout(() => {
        if (!mounted) return
        setIsBlinking(true)
        setTimeout(() => {
          if (!mounted) return
          setIsBlinking(false)
          scheduleBlink()
        }, 130)
      }, delay)
    }
    scheduleBlink()
    return () => {
      mounted = false
      clearTimeout(blinkTimerRef.current)
    }
  }, [])

  // ── Initial Center on Mount & Resize ─────────────────────────────────────
  useEffect(() => {
    const centerRobot = () => {
      if (wrapperRef.current?.parentElement) {
        const pb = wrapperRef.current.parentElement.getBoundingClientRect()
        const cx = Math.max(0, (pb.width - 160) / 2)
        const cy = Math.max(0, (pb.height - 210) / 2)
        if (posRef.current.x === 0 && posRef.current.y === 0) {
          posRef.current = { x: cx, y: cy }
          targetPosRef.current = { x: cx, y: cy }
          wrapperRef.current.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px)`
        }
      }
    }
    centerRobot()
    window.addEventListener('resize', centerRobot)
    return () => window.removeEventListener('resize', centerRobot)
  }, [])

  // ── 2. Pointer handler → update eye target + walking target ──────────────
  const handlePointerMove = useCallback((clientX, clientY) => {
    if (prefersReducedMotion) return

    // --- Eye tracking (normalized) ---
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect()
      const cx   = rect.left + rect.width  / 2
      const cy   = rect.top  + rect.height * 0.4
      const maxX = Math.max(window.innerWidth  * 0.5, 300)
      const maxY = Math.max(window.innerHeight * 0.5, 300)
      eyeCoordsRef.current.targetX = Math.max(-1, Math.min(1, (clientX - cx) / maxX))
      eyeCoordsRef.current.targetY = Math.max(-1, Math.min(1, (clientY - cy) / maxY))
      lastMoveTimeRef.current = Date.now()
    }

    // --- Walking target (parent-relative) ---
    if (wrapperRef.current) {
      const parent = wrapperRef.current.parentElement
      if (!parent) return
      const pb     = parent.getBoundingClientRect()
      const robotW = 160
      const robotH = 210
      const margin = 20
      const tx = clientX - pb.left - robotW / 2
      const ty = clientY - pb.top  - robotH / 2
      targetPosRef.current.x = Math.max(margin, Math.min(pb.width  - robotW - margin, tx))
      targetPosRef.current.y = Math.max(margin, Math.min(pb.height - robotH - margin, ty))
    }
  }, [prefersReducedMotion])

  // ── 3. Main RAF loop ──────────────────────────────────────────────────────
  useEffect(() => {
    let running = true

    const onMouseMove  = (e) => handlePointerMove(e.clientX, e.clientY)
    const onTouchMove  = (e) => {
      if (e.touches?.[0]) handlePointerMove(e.touches[0].clientX, e.touches[0].clientY)
    }
    const onTouchEnd   = () => { eyeCoordsRef.current.targetX = 0; eyeCoordsRef.current.targetY = 0 }
    const onMouseLeave = () => { eyeCoordsRef.current.targetX = 0; eyeCoordsRef.current.targetY = 0 }

    window.addEventListener('mousemove',   onMouseMove,  { passive: true })
    window.addEventListener('touchmove',   onTouchMove,  { passive: true })
    window.addEventListener('touchend',    onTouchEnd,   { passive: true })
    document.addEventListener('mouseleave', onMouseLeave, { passive: true })

    const renderLoop = () => {
      if (!running) return

      const ec  = eyeCoordsRef.current
      const pos = posRef.current
      const tgt = targetPosRef.current
      const now = Date.now()
      const isBusy = BUSY_STATES.has(state)

      // ── Idle eye drift ────────────────────────────────────────────────────
      if (now - lastMoveTimeRef.current > 3000 && (state === 'idle' || state === 'ready')) {
        const t = now * 0.001
        ec.targetX = Math.sin(t * 0.8) * 0.18
        ec.targetY = Math.cos(t * 0.6) * 0.12
      }
      const ls = prefersReducedMotion ? 0.2 : 0.08
      ec.currentX += (ec.targetX - ec.currentX) * ls
      ec.currentY += (ec.targetY - ec.currentY) * ls
      const curX = ec.currentX
      const curY = ec.currentY

      // ── Head rotation ─────────────────────────────────────────────────────
      if (headGroupRef.current && !prefersReducedMotion) {
        headGroupRef.current.setAttribute(
          'transform',
          `translate(${(curX*5).toFixed(2)}, ${(curY*3.5).toFixed(2)}) rotate(${(curX*9).toFixed(2)}, 80, 110)`
        )
      }

      // ── Pupil tracking ────────────────────────────────────────────────────
      const pX = curX * 7.0, pY = curY * 5.0
      ;[leftEyeRef, rightEyeRef].forEach(r =>
        r.current?.setAttribute('transform', `translate(${pX.toFixed(2)}, ${pY.toFixed(2)})`)
      )
      ;[leftCatchlightRef, rightCatchlightRef].forEach(r =>
        r.current?.setAttribute('transform', `translate(${(pX*0.85).toFixed(2)}, ${(pY*0.85).toFixed(2)})`)
      )

      // ── Position + walking animation ──────────────────────────────────────
      if (!isBusy && !prefersReducedMotion) {
        const dx   = tgt.x - pos.x
        const dy   = tgt.y - pos.y
        const dist = Math.sqrt(dx * dx + dy * dy)
        const WALK_THRESHOLD = 18
        const WALK_SPEED     = 2.4

        if (dist > WALK_THRESHOLD) {
          isWalkingRef.current = true
          walkPhaseRef.current += 0.13
          if (Math.abs(dx) > 2) facingRef.current = dx > 0 ? 1 : -1
          const step = Math.min(WALK_SPEED, dist)
          pos.x += (dx / dist) * step
          pos.y += (dy / dist) * step
        } else {
          if (isWalkingRef.current) {
            // Reset limbs when stopping
            ;[leftLegRef,rightLegRef,leftArmRef,rightArmRef,leftHandRef,rightHandRef].forEach(r =>
              r.current?.removeAttribute('transform')
            )
          }
          isWalkingRef.current = false
          walkPhaseRef.current = 0
        }

        // Apply position to wrapper
        wrapperRef.current && (
          wrapperRef.current.style.transform = `translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px)`
        )

        // ── Direction flip on body group ──────────────────────────────────
        const f = facingRef.current
        bodyGroupRef.current?.setAttribute(
          'transform',
          f === -1 ? `scale(-1,1) translate(-160,0)` : ''
        )

        // ── Limb animation while walking ──────────────────────────────────
        if (isWalkingRef.current) {
          const sinP   = Math.sin(walkPhaseRef.current)
          const LEG    = 22  // max leg rotation degrees
          const ARM    = 18

          leftLegRef.current?.setAttribute('transform',  `rotate(${( sinP*LEG).toFixed(2)}, 66, 185)`)
          rightLegRef.current?.setAttribute('transform', `rotate(${(-sinP*LEG).toFixed(2)}, 94, 185)`)

          leftArmRef.current?.setAttribute('transform',  `rotate(${(-sinP*ARM-15).toFixed(2)}, 34, 145)`)
          leftHandRef.current?.setAttribute('transform', `rotate(${(-sinP*ARM-15).toFixed(2)}, 34, 145)`)
          rightArmRef.current?.setAttribute('transform',  `rotate(${(sinP*ARM+15).toFixed(2)}, 126, 145)`)
          rightHandRef.current?.setAttribute('transform', `rotate(${(sinP*ARM+15).toFixed(2)}, 126, 145)`)
        }
      } else {
        // Busy state: stop walking, reset everything
        if (isWalkingRef.current) {
          isWalkingRef.current = false
          ;[leftLegRef,rightLegRef,leftArmRef,rightArmRef,leftHandRef,rightHandRef].forEach(r =>
            r.current?.removeAttribute('transform')
          )
          bodyGroupRef.current?.removeAttribute('transform')
        }
      }

      animFrameRef.current = requestAnimationFrame(renderLoop)
    }

    animFrameRef.current = requestAnimationFrame(renderLoop)
    return () => {
      running = false
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
      window.removeEventListener('mousemove',   onMouseMove)
      window.removeEventListener('touchmove',   onTouchMove)
      window.removeEventListener('touchend',    onTouchEnd)
      document.removeEventListener('mouseleave', onMouseLeave)
    }
  }, [handlePointerMove, prefersReducedMotion, state])

  // ── Eye rendering ─────────────────────────────────────────────────────────
  const renderEyes = (shape) => {
    if (isBlinking) return (
      <g className="mimo-blinking-eyes">
        <line x1="52" y1="78" x2="72"  y2="78" stroke={glowColor} strokeWidth="3.5" strokeLinecap="round" />
        <line x1="88" y1="78" x2="108" y2="78" stroke={glowColor} strokeWidth="3.5" strokeLinecap="round" />
      </g>
    )
    switch (shape) {
      case 'searching': return (
        <g className="mimo-searching-eyes">
          <g ref={leftEyeRef}>
            <ellipse cx="62" cy="78" rx="12" ry="12" fill="#38bdf8" opacity="0.95" />
            <ellipse cx="62" cy="78" rx="6"  ry="6"  fill="#ffffff" opacity="0.8"  />
          </g>
          <g ref={rightEyeRef}>
            <ellipse cx="98" cy="78" rx="12" ry="12" fill="#38bdf8" opacity="0.95" />
            <ellipse cx="98" cy="78" rx="6"  ry="6"  fill="#ffffff" opacity="0.8"  />
          </g>
          <line x1="45" y1="80" x2="115" y2="80" stroke="#38bdf8" strokeWidth="2" opacity="0.8" className="mimo-radar-scan" />
        </g>
      )
      case 'wide': return (
        <>
          <g ref={leftEyeRef}><ellipse  cx="62" cy="78" rx="12" ry="13" fill="#4ade80" opacity="0.95" /></g>
          <g ref={rightEyeRef}><ellipse cx="98" cy="78" rx="12" ry="13" fill="#4ade80" opacity="0.95" /></g>
          <g ref={leftCatchlightRef}><ellipse  cx="63" cy="74" rx="4.5" ry="3.5" fill="white" opacity="0.75" /></g>
          <g ref={rightCatchlightRef}><ellipse cx="99" cy="74" rx="4.5" ry="3.5" fill="white" opacity="0.75" /></g>
        </>
      )
      case 'thinking': return (
        <>
          <g ref={leftEyeRef}><ellipse  cx="62" cy="78" rx="11" ry="8"  fill="#fbbf24" opacity="0.95" /></g>
          <g ref={rightEyeRef}><ellipse cx="98" cy="76" rx="11" ry="11" fill="#fbbf24" opacity="0.95" /></g>
          <g ref={leftCatchlightRef}><ellipse  cx="62" cy="76" rx="3.5" ry="2.5" fill="white" opacity="0.6" /></g>
          <g ref={rightCatchlightRef}><ellipse cx="98" cy="73" rx="3.5" ry="2.5" fill="white" opacity="0.6" /></g>
        </>
      )
      case 'happy-squint': return (
        <>
          <path d="M51 76 Q62 64 73 76" stroke="#4ade80" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M87 76 Q98 64 109 76" stroke="#4ade80" strokeWidth="4" fill="none" strokeLinecap="round" />
        </>
      )
      case 'sad': return (
        <>
          <g ref={leftEyeRef}><ellipse  cx="62" cy="80" rx="10" ry="9" fill="#f87171" opacity="0.85" /></g>
          <g ref={rightEyeRef}><ellipse cx="98" cy="80" rx="10" ry="9" fill="#f87171" opacity="0.85" /></g>
          <line x1="54" y1="69" x2="70"  y2="74" stroke="#f87171" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="90" y1="74" x2="106" y2="69" stroke="#f87171" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )
      case 'confused': return (
        <>
          <g ref={leftEyeRef}><ellipse  cx="62" cy="77" rx="11" ry="11" fill="#fbbf24" opacity="0.9" /></g>
          <g ref={rightEyeRef}><ellipse cx="98" cy="79" rx="10" ry="9"  fill="#fbbf24" opacity="0.9" /></g>
          <path d="M53 66 Q62 61 67 69" stroke="#fbbf24" strokeWidth="2" fill="none" strokeLinecap="round" />
          <g ref={leftCatchlightRef}><ellipse cx="63" cy="74" rx="3" ry="2" fill="white" opacity="0.6" /></g>
        </>
      )
      case 'focused': return (
        <>
          <g ref={leftEyeRef}><ellipse  cx="62" cy="79" rx="11" ry="9" fill="#7c5cbf" opacity="0.95" /></g>
          <g ref={rightEyeRef}><ellipse cx="98" cy="79" rx="11" ry="9" fill="#7c5cbf" opacity="0.95" /></g>
          <line x1="51" y1="69" x2="73"  y2="69" stroke="#7c5cbf" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="87" y1="69" x2="109" y2="69" stroke="#7c5cbf" strokeWidth="2.5" strokeLinecap="round" />
          <g ref={leftCatchlightRef}><ellipse  cx="63" cy="76" rx="3.5" ry="2.5" fill="white" opacity="0.6" /></g>
          <g ref={rightCatchlightRef}><ellipse cx="99" cy="76" rx="3.5" ry="2.5" fill="white" opacity="0.6" /></g>
        </>
      )
      default: return (
        <>
          <g ref={leftEyeRef}><ellipse  cx="62" cy="78" rx="11.5" ry="11.5" fill="#4f8ef7" opacity="0.95" className="mimo-eye-left"  /></g>
          <g ref={rightEyeRef}><ellipse cx="98" cy="78" rx="11.5" ry="11.5" fill="#4f8ef7" opacity="0.95" className="mimo-eye-right" /></g>
          <g ref={leftCatchlightRef}><ellipse  cx="63.5" cy="74.5" rx="4" ry="3" fill="white" opacity="0.75" /></g>
          <g ref={rightCatchlightRef}><ellipse cx="99.5" cy="74.5" rx="4" ry="3" fill="white" opacity="0.75" /></g>
        </>
      )
    }
  }

  // ── Mouth rendering ───────────────────────────────────────────────────────
  const renderMouth = (shape) => {
    switch (shape) {
      case 'wide-smile': return <path d="M55 97 Q80 115 105 97" stroke="#4ade80" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      case 'open-small': return <ellipse cx="80" cy="102" rx="8"  ry="6" fill="#ff9999" opacity="0.85" />
      case 'speaking':   return <ellipse cx="80" cy="101" rx="10" ry="8" fill="#ff9999" opacity="0.85" className="mimo-mouth-speak" />
      case 'worried':    return <path d="M60 105 Q80 95 100 105" stroke="#f87171" strokeWidth="3" fill="none" strokeLinecap="round" />
      case 'hmm':        return <path d="M66 101 Q80 97 94 101"  stroke="#fbbf24" strokeWidth="3" fill="none" strokeLinecap="round" />
      case 'squiggle':   return <path d="M60 101 Q68 95 76 101 Q84 107 92 101 Q96 98 100 101" stroke="#fbbf24" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      case 'straight':   return <line x1="66" y1="101" x2="94" y2="101" stroke="#7c5cbf" strokeWidth="3" strokeLinecap="round" />
      default:           return <path d="M60 100 Q80 112 100 100" stroke="#ff9999" strokeWidth="3" fill="none" strokeLinecap="round" />
    }
  }

  const currentLabel = statusMessage || STATE_LABELS[state] || 'Ready'

  return (
    /*
      wrapperRef: position div that moves across the MIMO area via RAF
      containerRef: used for getBoundingClientRect for eye-tracking center
    */
    <div ref={wrapperRef} className="mimo-wrapper" style={{ willChange: 'transform' }}>
      <div className={`mimo-container mimo-${state}`} ref={containerRef} title={`MIMO is ${state}`}>
        <svg width="160" height="210" viewBox="0 0 160 210" xmlns="http://www.w3.org/2000/svg" className="mimo-svg">
          <defs>
            <radialGradient id="bodyGrad" cx="50%" cy="40%" r="60%">
              <stop offset="0%"   stopColor="#ffffff" />
              <stop offset="100%" stopColor="#c8d8f8" />
            </radialGradient>
            <radialGradient id="visorGrad" cx="50%" cy="40%" r="60%">
              <stop offset="0%"   stopColor="#1a2040" />
              <stop offset="100%" stopColor="#0d1225" />
            </radialGradient>
            <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="coloredBlur" />
              <feMerge><feMergeNode in="coloredBlur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
            <filter id="bodyGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="6" result="coloredBlur" />
              <feMerge><feMergeNode in="coloredBlur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>

          {/* Ground glow */}
          <ellipse cx="80" cy="202" rx="45" ry="8" fill={glowColor} opacity="0.25" className="mimo-ground-glow" />

          {/* Body group — direction scale applied by RAF */}
          <g ref={bodyGroupRef} className="mimo-body-group">
            {/* Torso */}
            <ellipse cx="80" cy="162" rx="38" ry="40" fill="url(#bodyGrad)" filter="url(#bodyGlow)" />
            <ellipse cx="80" cy="162" rx="38" ry="40" fill="none" stroke={glowColor} strokeWidth="1.5" opacity="0.4" />
            {/* M Badge */}
            <rect x="62" y="150" width="36" height="28" rx="8" fill={glowColor} opacity="0.9" />
            <text x="80" y="170" textAnchor="middle" fill="white" fontSize="18" fontWeight="bold" fontFamily="Arial, sans-serif">M</text>
            {/* Left Arm */}
            <g ref={leftArmRef}>
              <ellipse cx="34" cy="155" rx="10" ry="22" fill="url(#bodyGrad)" transform="rotate(-15 34 155)" />
              <ellipse cx="34" cy="155" rx="10" ry="22" fill="none" stroke={glowColor} strokeWidth="1" opacity="0.3" transform="rotate(-15 34 155)" />
            </g>
            {/* Right Arm */}
            <g ref={rightArmRef}>
              <ellipse cx="126" cy="155" rx="10" ry="22" fill="url(#bodyGrad)" transform="rotate(15 126 155)" />
              <ellipse cx="126" cy="155" rx="10" ry="22" fill="none" stroke={glowColor} strokeWidth="1" opacity="0.3" transform="rotate(15 126 155)" />
            </g>
            {/* Left Hand */}
            <g ref={leftHandRef}><circle cx="27"  cy="174" r="9" fill="url(#bodyGrad)" /></g>
            {/* Right Hand */}
            <g ref={rightHandRef}><circle cx="133" cy="174" r="9" fill="url(#bodyGrad)" /></g>
            {/* Left Leg */}
            <g ref={leftLegRef}><ellipse  cx="66" cy="198" rx="10" ry="12" fill="#c8d4e8" /></g>
            {/* Right Leg */}
            <g ref={rightLegRef}><ellipse cx="94" cy="198" rx="10" ry="12" fill="#c8d4e8" /></g>
          </g>

          {/* Head group — rotates toward mouse */}
          <g className="mimo-head-group" ref={headGroupRef}>
            {/* Antenna */}
            <line x1="80" y1="12" x2="80" y2="32" stroke="#c8d4e8" strokeWidth="4" strokeLinecap="round" />
            <circle cx="80" cy="10" r="8" fill={glowColor} filter="url(#glow)" className="mimo-antenna-ball" />
            <circle cx="80" cy="10" r="5" fill="white" opacity="0.6" />
            {/* Ears */}
            <ellipse cx="22"  cy="78" rx="12" ry="20" fill="#d0dcf0" opacity="0.8" />
            <ellipse cx="22"  cy="78" rx="8"  ry="14" fill="#b8c8e8" />
            <ellipse cx="138" cy="78" rx="12" ry="20" fill="#d0dcf0" opacity="0.8" />
            <ellipse cx="138" cy="78" rx="8"  ry="14" fill="#b8c8e8" />
            {/* Head shell */}
            <ellipse cx="80" cy="75" rx="52" ry="55" fill="url(#bodyGrad)" filter="url(#bodyGlow)" className="mimo-head" />
            <ellipse cx="80" cy="75" rx="52" ry="55" fill="none" stroke={glowColor} strokeWidth="1.5" opacity="0.4" />
            {/* Visor */}
            <ellipse cx="80" cy="80" rx="40" ry="38" fill="url(#visorGrad)" />
            <ellipse cx="80" cy="80" rx="40" ry="38" fill="none" stroke={glowColor} strokeWidth="1.5" opacity="0.6" />
            <ellipse cx="62" cy="58" rx="12" ry="5" fill="white" opacity="0.12" />
            {/* Eyes */}
            <g filter="url(#glow)" className="mimo-eyes">{renderEyes(expr.eyeShape)}</g>
            {/* Blush */}
            <ellipse cx="45"  cy="100" rx="10" ry="6" fill="#ff9999" opacity="0.32" />
            <ellipse cx="115" cy="100" rx="10" ry="6" fill="#ff9999" opacity="0.32" />
            {/* Mouth */}
            <g filter="url(#glow)" className="mimo-mouth">{renderMouth(expr.mouthShape)}</g>
            {/* State overlays */}
            {state === 'thinking' && (
              <g className="mimo-think-dots">
                <circle cx="112" cy="45" r="4" fill={glowColor} opacity="0.9" />
                <circle cx="124" cy="38" r="3" fill={glowColor} opacity="0.7" />
                <circle cx="133" cy="30" r="2" fill={glowColor} opacity="0.5" />
              </g>
            )}
            {state === 'listening' && (
              <g className="mimo-listen-waves">
                <path d="M20 65 Q12 75 20 85" stroke={glowColor} strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0.9" />
                <path d="M12 60 Q0 75 12 90"  stroke={glowColor} strokeWidth="2"   fill="none" strokeLinecap="round" opacity="0.6" />
              </g>
            )}
            {(state === 'speaking' || state === 'responding') && (
              <g className="mimo-speak-waves">
                <path d="M140 65 Q148 75 140 85" stroke={glowColor} strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0.9" />
                <path d="M148 60 Q160 75 148 90" stroke={glowColor} strokeWidth="2"   fill="none" strokeLinecap="round" opacity="0.6" />
              </g>
            )}
            {state === 'happy' && (
              <g className="mimo-sparkles">
                <path d="M118 28 L120 22 L122 28 L128 30 L122 32 L120 38 L118 32 L112 30 Z" fill="#fbbf24" opacity="0.95" />
                <path d="M28  42 L30  37 L32  42 L37  44 L32  46 L30  51 L28  46 L23  44 Z" fill="#fbbf24" opacity="0.8"  />
              </g>
            )}
            {state === 'confused' && <text x="118" y="40" fontSize="22" fill={glowColor} className="mimo-question">?</text>}
            {state === 'error'    && <text x="118" y="40" fontSize="22" fill="#f87171" fontWeight="bold">!</text>}
          </g>
        </svg>

        {/* Status Pill */}
        <div className="mimo-status-label" aria-live="polite">{currentLabel}</div>
      </div>
    </div>
  )
}
