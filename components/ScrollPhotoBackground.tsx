'use client'

import Image from 'next/image'
import { useEffect, useRef } from 'react'

const SCROLL_PHOTOS = [
  '/care/rehab-1.jpg',
  '/care/rehab-2.jpg',
  '/care/rehab-3.jpg',
  '/care/rehab-4.jpg',
  '/care/rehab-5.jpg',
  '/care/rehab-6.jpg',
  '/care/rehab-7.jpg',
]

export default function ScrollPhotoBackground() {
  const backgroundRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0

    const updatePhotos = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const scrollableHeight =
          document.documentElement.scrollHeight - window.innerHeight
        const scrollProgress =
          scrollableHeight > 0 ? window.scrollY / scrollableHeight : 0
        const photoPosition =
          Math.max(0, Math.min(1, scrollProgress)) *
          (SCROLL_PHOTOS.length - 1)
        const prefersReducedMotion = window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        ).matches

        backgroundRef.current
          ?.querySelectorAll<HTMLImageElement>('.scroll-background-image')
          .forEach((image, index) => {
            const distance = Math.abs(photoPosition - index)
            const opacity = Math.max(0, 1 - distance)

            image.style.opacity = String(opacity)
            image.style.transform = prefersReducedMotion
              ? 'none'
              : `scale(${1.06 - opacity * 0.025})`
          })
      })
    }

    updatePhotos()
    window.addEventListener('scroll', updatePhotos, { passive: true })
    window.addEventListener('resize', updatePhotos)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', updatePhotos)
      window.removeEventListener('resize', updatePhotos)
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
