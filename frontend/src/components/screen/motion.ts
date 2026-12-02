import gsap from 'gsap'
import { useGSAP } from '@gsap/react'

gsap.registerPlugin(useGSAP)

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const MOTION = {
  ease: 'power2.out',
  easeInOut: 'power2.inOut',
  enter: 0.45,
  fade: 0.25,
  stagger: 0.06,
  distance: 12,
} as const

export { gsap, useGSAP }
