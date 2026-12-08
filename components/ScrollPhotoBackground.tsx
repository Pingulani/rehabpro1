'use client'

import Image from 'next/image'
import { useEffect, useRef } from 'react'

const SCROLL_PHOTOS = [
  '/care/landing-clinical-notes.jpg',
  '/care/landing-clinician.jpg',
  '/care/landing-doctor.jpg',
  '/care/landing-mobility-therapy.jpg',
  '/care/landing-rehab-walking.jpg',
  '/care/landing-support-group.jpg',
]

const LAST_STARTING_PHOTO_KEY = 'rehabpro-landing-starting-photo'

export default function ScrollPhotoBackground() {
  const backgroundRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0
    let currentPosition = 0
    let targetPosition = 0
    const previousStart = window.sessionStorage.getItem(
      LAST_STARTING_PHOTO_KEY,
    )
    const startingOptions = SCROLL_PHOTOS.map((_, index) => index).filter(
      (index) => index !== 5 && String(index) !== previousStart,
    )
    const startingIndex =
      startingOptions[Math.floor(Math.random() * startingOptions.length)]

    window.sessionStorage.setItem(
      LAST_STARTING_PHOTO_KEY,
      String(startingIndex),
    )

    const renderPhotos = () => {
      frame = 0
      const prefersReducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches

      if (prefersReducedMotion) {
        currentPosition = Math.round(targetPosition)
      } else {
        currentPosition += (targetPosition - currentPosition) * 0.045
        if (Math.abs(targetPosition - currentPosition) < 0.001) {
          currentPosition = targetPosition
        }
      }

      backgroundRef.current
        ?.querySelectorAll<HTMLImageElement>('.scroll-background-image')
        .forEach((image, index) => {
          const sequenceIndex =
            (index - startingIndex + SCROLL_PHOTOS.length) %
            SCROLL_PHOTOS.length
          const distance = Math.abs(currentPosition - sequenceIndex)
          const linearOpacity = Math.max(0, 1 - distance)
          const opacity =
            linearOpacity * linearOpacity * (3 - 2 * linearOpacity)

          image.style.opacity = String(opacity)
          image.style.transform = prefersReducedMotion
            ? 'none'
            : `scale(${1.06 - opacity * 0.025})`
        })

      if (
        !prefersReducedMotion &&
        Math.abs(targetPosition - currentPosition) >= 0.001
      ) {
        frame = requestAnimationFrame(renderPhotos)
      }
    }

    const updateScrollTarget = () => {
      const scrollableHeight =
        document.documentElement.scrollHeight - window.innerHeight
      const scrollProgress =
        scrollableHeight > 0 ? window.scrollY / scrollableHeight : 0

      targetPosition =
        Math.max(0, Math.min(1, scrollProgress)) * (SCROLL_PHOTOS.length - 1)

      if (frame === 0) {
        frame = requestAnimationFrame(renderPhotos)
      }
    }

    updateScrollTarget()
    window.addEventListener('scroll', updateScrollTarget, { passive: true })
    window.addEventListener('resize', updateScrollTarget)

    return () => {
      if (frame !== 0) {
        cancelAnimationFrame(frame)
      }
      window.removeEventListener('scroll', updateScrollTarget)
      window.removeEventListener('resize', updateScrollTarget)
    }
  }, [])

  return (
    <div ref={backgroundRef} className="scroll-background" aria-hidden="true">
      {SCROLL_PHOTOS.map((photo, index) => (
        <Image
          key={photo}
          src={photo}
          alt=""
          fill
          sizes="100vw"
          className={`scroll-background-image${index === 0 ? ' is-active' : ''}`}
        />
      ))}
      <div className="scroll-background-tint" />
    </div>
  )
}
