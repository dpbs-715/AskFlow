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

export interface BookTurnOptions {
  stage: HTMLElement
  coverLayer: HTMLElement
  contentLayer: HTMLElement
  onComplete: () => void
}

export interface BookTurnHandle {
  timeline: gsap.core.Timeline
  cleanup: () => void
}

export function animateBookTurn({
  stage,
  coverLayer,
  contentLayer,
  onComplete,
}: BookTurnOptions): BookTurnHandle | null {
  const leaf = coverLayer.querySelector<HTMLElement>('.folio-sheet') ?? coverLayer
  const shade = coverLayer.querySelector<HTMLElement>('.folio-shade')
  const managed: HTMLElement[] = shade
    ? [contentLayer, coverLayer, leaf, shade]
    : [contentLayer, coverLayer, leaf]

  const clearAll = () => {
    gsap.set(managed, { clearProps: 'all' })
  }

  if (prefersReducedMotion()) {
    clearAll()
    onComplete()
    return null
  }

  let finished = false
  let timeline!: gsap.core.Timeline

  const ctx = gsap.context(() => {
    gsap.set(leaf, { transformOrigin: 'left center', force3D: true })
    gsap.set(coverLayer, { '--book-backdrop': 1, autoAlpha: 1 })
    if (shade) gsap.set(shade, { opacity: 0 })
    gsap.set(contentLayer, {
      opacity: 0.35,
      scale: 0.986,
      x: 18,
      transformOrigin: '50% 18%',
      force3D: true,
    })

    timeline = gsap.timeline({
      onComplete: () => {
        if (finished) return
        finished = true
        ctx.kill()
        clearAll()
        onComplete()
      },
    })

    timeline
      .to(
        leaf,
        {
          rotationY: -94,
          duration: 0.56,
          ease: 'power3.inOut',
        },
        0,
      )
      .to(
        leaf,
        {
          z: 28,
          skewY: -1.2,
          duration: 0.24,
          ease: 'power2.out',
        },
        0,
      )
      .to(
        leaf,
        {
          z: 0,
          skewY: 0,
          duration: 0.32,
          ease: 'power2.inOut',
        },
        0.24,
      )
      .to(
        coverLayer,
        {
          '--book-backdrop': 0,
          duration: 0.32,
          ease: 'power2.out',
        },
        0.06,
      )
      .to(
        coverLayer,
        {
          autoAlpha: 0,
          duration: 0.22,
          ease: 'power2.out',
        },
        0.36,
      )
      .to(
        contentLayer,
        {
          opacity: 1,
          scale: 1,
          x: 0,
          duration: 0.44,
          ease: 'power3.out',
        },
        0.18,
      )

    if (shade) {
      timeline
        .to(
          shade,
          {
            opacity: 0.55,
            duration: 0.26,
            ease: 'power2.out',
          },
          0,
        )
        .to(
          shade,
          {
            opacity: 0.12,
            duration: 0.28,
            ease: 'power2.in',
          },
          0.26,
        )
    }
  }, stage)

  const cleanup = () => {
    if (finished) return
    finished = true
    timeline.kill()
    ctx.revert()
    clearAll()
  }

  return { timeline, cleanup }
}
