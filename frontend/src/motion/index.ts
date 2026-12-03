import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { SplitText } from 'gsap/SplitText'

gsap.registerPlugin(useGSAP, SplitText)

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Ritmo único de movimento da aplicação: entradas curtas, saídas mais curtas, sem quique. */
export const MOTION = {
  ease: 'power3.out',
  easeIn: 'power2.in',
  easeInOut: 'power2.inOut',
  enter: 0.55,
  exit: 0.2,
  stagger: 0.06,
  distance: 14,
} as const

export { gsap, SplitText, useGSAP }
