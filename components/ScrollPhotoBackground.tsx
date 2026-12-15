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
    let idleTimer = 0
    let autoplayTimer = 0
    const previousStart = window.sessionStorage.getItem(
      LAST_STARTING_PHOTO_KEY,
    )
    const startingOptions = SCROLL_PHOTOS.map((_, index) => index).filter(
      (index) => index !== 5 && String(index) !== previousStart,
    )
    const startingIndex =
      startingOptions[Math.floor(Math.random() * startingOptions.length)]

    currentPosition = startingIndex
    targetPosition = startingIndex
    window.sessionStorage.setItem(
      LAST_STARTING_PHOTO_KEY,
      String(startingIndex),
    )

    const prefersReducedMotion = () =>
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const renderPhotos = () => {
      frame = 0
      const reduceMotion = prefersReducedMotion()
      let distance = targetPosition - currentPosition

      if (distance > SCROLL_PHOTOS.length / 2) {
        distance -= SCROLL_PHOTOS.length
      } else if (distance < -SCROLL_PHOTOS.length / 2) {
        distance += SCROLL_PHOTOS.length
      }

      if (reduceMotion) {
        currentPosition = Math.round(targetPosition)
      } else {
        currentPosition += distance * 0.045
        if (Math.abs(distance) < 0.001) {
          currentPosition = targetPosition
        }
      }

      backgroundRef.current
        ?.querySelectorAll<HTMLImageElement>('.scroll-background-image')
        .forEach((image, index) => {
          let imageDistance = Math.abs(currentPosition - index)
          imageDistance = Math.min(imageDistance, SCROLL_PHOTOS.length - imageDistance)
          const linearOpacity = Math.max(0, 1 - imageDistance)
          const opacity =
            linearOpacity * linearOpacity * (3 - 2 * linearOpacity)

          image.style.opacity = String(opacity)
          image.style.transform = reduceMotion
            ? 'none'
            : `scale(${1.06 - opacity * 0.025})`
        })

      if (
        !reduceMotion &&
        Math.abs(distance) >= 0.001
      ) {
        frame = requestAnimationFrame(renderPhotos)
      }
    }

    const setScrollTarget = () => {
      const scrollableHeight =
        document.documentElement.scrollHeight - window.innerHeight
      const scrollProgress =
        scrollableHeight > 0 ? window.scrollY / scrollableHeight : 0

      targetPosition =
        (startingIndex +
          Math.max(0, Math.min(1, scrollProgress)) *
            (SCROLL_PHOTOS.length - 1)) %
        SCROLL_PHOTOS.length

      if (frame === 0) {
        frame = requestAnimationFrame(renderPhotos)
      }
    }

    const advancePhoto = () => {
      targetPosition = (targetPosition + 1) % SCROLL_PHOTOS.length
      if (frame === 0) {
        frame = requestAnimationFrame(renderPhotos)
      }
    }

    const startAutoplay = () => {
      idleTimer = 0
      if (prefersReducedMotion()) return

      advancePhoto()
      autoplayTimer = window.setInterval(() => {
        if (prefersReducedMotion()) {
          window.clearInterval(autoplayTimer)
          autoplayTimer = 0
          return
        }

        advancePhoto()
      }, 3000)
    }

    const scheduleAutoplay = () => {
      window.clearTimeout(idleTimer)
      window.clearInterval(autoplayTimer)
      idleTimer = 0
      autoplayTimer = 0

      if (!prefersReducedMotion()) {
        idleTimer = window.setTimeout(startAutoplay, 3000)
      }
    }

    const handleScroll = () => {
      window.clearTimeout(idleTimer)
      window.clearInterval(autoplayTimer)
      idleTimer = 0
      autoplayTimer = 0
      setScrollTarget()
      scheduleAutoplay()
    }

    const handleResize = () => {
      setScrollTarget()
    }

    setScrollTarget()
    scheduleAutoplay()
    window.addEventListener('scroll', handleScroll, { passive: true })
    window.addEventListener('resize', handleResize)

    return () => {
      if (frame !== 0) {
        cancelAnimationFrame(frame)
      }
      window.clearTimeout(idleTimer)
      window.clearInterval(autoplayTimer)
      window.removeEventListener('scroll', handleScroll)
      window.removeEventListener('resize', handleResize)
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
