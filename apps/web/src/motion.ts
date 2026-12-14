import type { InjectionKey, Ref } from 'vue'
import { gsap } from 'gsap'

export const bookTurningKey: InjectionKey<Readonly<Ref<boolean>>> = Symbol('bookTurning')

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const NO_PREFERENCE_QUERY = '(prefers-reduced-motion: no-preference)'
const REVEAL_CLEAR_PROPS =
  'height,minHeight,paddingTop,paddingBottom,marginTop,marginBottom,opacity,overflow,transform'

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(REDUCED_MOTION_QUERY).matches
}

export interface EntranceOptions {
  y?: number
  duration?: number
  stagger?: number
  delay?: number
  ease?: string
}

export function animateEntrance(
  root: HTMLElement | null | undefined,
  selector: string,
  options: EntranceOptions = {},
): gsap.MatchMedia | null {
  if (!root || typeof window === 'undefined') return null
  const { y = 12, duration = 0.42, stagger = 0.05, delay = 0, ease = 'power3.out' } = options

  const mm = gsap.matchMedia()
  mm.add(
    NO_PREFERENCE_QUERY,
    () => {
      const targets = root.querySelectorAll(selector)
      if (!targets.length) return
      gsap.from(targets, {
        y,
        opacity: 0,
        duration,
        stagger,
        delay,
        ease,
        clearProps: 'transform,opacity',
      })
    },
    root,
  )
  return mm
}

export interface PulseOptions {
  scale?: number
  duration?: number
}

export function pulseElement(
  target: HTMLElement | null | undefined,
  options: PulseOptions = {},
): gsap.core.Tween | null {
  if (!target || prefersReducedMotion()) return null
  const { scale = 0.992, duration = 0.2 } = options
  gsap.killTweensOf(target, 'scale')
  return gsap.fromTo(
    target,
    { scale },
    {
      scale: 1,
      duration,
      ease: 'power2.out',
      overwrite: 'auto',
      clearProps: 'transform',
    },
  )
}

export interface RevealOptions {
  enterDuration?: number
  leaveDuration?: number
  y?: number
}

export interface RevealHooks {
  onEnter: (el: Element, done: () => void) => void
  onLeave: (el: Element, done: () => void) => void
  onCancel: (el: Element) => void
  cleanup: () => void
}

export function createRevealHooks(options: RevealOptions = {}): RevealHooks {
  const { enterDuration = 0.24, leaveDuration = 0.18, y = 4 } = options
  const active = new Set<gsap.core.Tween>()

  function clearElement(el: HTMLElement) {
    gsap.killTweensOf(el)
    gsap.set(el, { clearProps: REVEAL_CLEAR_PROPS })
  }

  function onEnter(el: Element, done: () => void) {
    if (!(el instanceof HTMLElement)) {
      done()
      return
    }
    clearElement(el)
    if (prefersReducedMotion()) {
      done()
      return
    }
    const styles = getComputedStyle(el)
    const targetHeight = el.offsetHeight
    const targetPaddingTop = styles.paddingTop
    const targetPaddingBottom = styles.paddingBottom
    const targetMarginTop = styles.marginTop
    const targetMarginBottom = styles.marginBottom

    const tween = gsap.fromTo(
      el,
      {
        height: 0,
        minHeight: 0,
        paddingTop: 0,
        paddingBottom: 0,
        marginTop: 0,
        marginBottom: 0,
        opacity: 0,
        y: -y,
        overflow: 'hidden',
      },
      {
        height: targetHeight,
        minHeight: 0,
        paddingTop: targetPaddingTop,
        paddingBottom: targetPaddingBottom,
        marginTop: targetMarginTop,
        marginBottom: targetMarginBottom,
        opacity: 1,
        y: 0,
        duration: enterDuration,
        ease: 'power3.out',
        clearProps: REVEAL_CLEAR_PROPS,
        onComplete: () => {
          active.delete(tween)
          done()
        },
      },
    )
    active.add(tween)
  }

  function onLeave(el: Element, done: () => void) {
    if (!(el instanceof HTMLElement)) {
      done()
      return
    }
    gsap.killTweensOf(el)
    if (prefersReducedMotion()) {
      gsap.set(el, { clearProps: REVEAL_CLEAR_PROPS })
      done()
      return
    }
    const currentHeight = el.offsetHeight
    const tween = gsap.fromTo(
      el,
      {
        height: currentHeight,
        minHeight: 0,
        opacity: 1,
        y: 0,
        overflow: 'hidden',
      },
      {
        height: 0,
        minHeight: 0,
        paddingTop: 0,
        paddingBottom: 0,
        marginTop: 0,
        marginBottom: 0,
        opacity: 0,
        y: -y,
        duration: leaveDuration,
        ease: 'power2.out',
        onComplete: () => {
          active.delete(tween)
          gsap.set(el, { clearProps: REVEAL_CLEAR_PROPS })
          done()
        },
      },
    )
    active.add(tween)
  }

  function onCancel(el: Element) {
    if (!(el instanceof HTMLElement)) return
    clearElement(el)
  }

  function cleanup() {
    for (const tween of active) {
      tween.kill()
    }
    active.clear()
  }

  return { onEnter, onLeave, onCancel, cleanup }
}
