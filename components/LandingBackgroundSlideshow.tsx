'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'

const BACKGROUND_PHOTOS = [
  '/care/landing-clinical-notes.jpg',
  '/care/landing-clinician.jpg',
  '/care/landing-doctor.jpg',
  '/care/landing-mobility-therapy.jpg',
  '/care/landing-rehab-walking.jpg',
  '/care/landing-support-group.jpg',
]

const LAST_STARTING_PHOTO_KEY = 'rehabpro-landing-starting-photo'

export default function LandingBackgroundSlideshow() {
  const [activePhoto, setActivePhoto] = useState(0)

  useEffect(() => {
    const previousStart = window.sessionStorage.getItem(
      LAST_STARTING_PHOTO_KEY,
    )
    const startingOptions = BACKGROUND_PHOTOS.map((_, index) => index).filter(
      (index) => index !== 5 && String(index) !== previousStart,
    )
    const startingIndex =
      startingOptions[Math.floor(Math.random() * startingOptions.length)]

    const startingPhotoFrame = window.requestAnimationFrame(() =>
      setActivePhoto(startingIndex),
    )
    window.sessionStorage.setItem(
      LAST_STARTING_PHOTO_KEY,
      String(startingIndex),
    )

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return () => window.cancelAnimationFrame(startingPhotoFrame)
    }

    const slideshowTimer = window.setInterval(() => {
      setActivePhoto((currentPhoto) => (currentPhoto + 1) % BACKGROUND_PHOTOS.length)
    }, 3000)

    return () => {
      window.cancelAnimationFrame(startingPhotoFrame)
      window.clearInterval(slideshowTimer)
    }
  }, [])

  return (
    <div className="landing-background" aria-hidden="true">
      {BACKGROUND_PHOTOS.map((photo, index) => (
        <Image
          key={photo}
          src={photo}
          alt=""
          fill
          sizes="100vw"
          className={`landing-background-image${index === activePhoto ? ' is-active' : ''}`}
        />
      ))}
      <div className="landing-background-tint" />
    </div>
  )
}
