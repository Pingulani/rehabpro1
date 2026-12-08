'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'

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
  const [activePhoto, setActivePhoto] = useState(0)

  useEffect(() => {
    let frame = 0

    const updateActivePhoto = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const scrollableHeight =
          document.documentElement.scrollHeight - window.innerHeight
        const scrollProgress =
          scrollableHeight > 0 ? window.scrollY / scrollableHeight : 0
        const photoIndex = Math.min(
          SCROLL_PHOTOS.length - 1,
          Math.floor(scrollProgress * SCROLL_PHOTOS.length),
        )

        setActivePhoto((currentPhoto) =>
          currentPhoto === photoIndex ? currentPhoto : photoIndex,
        )
      })
    }

    updateActivePhoto()
    window.addEventListener('scroll', updateActivePhoto, { passive: true })
    window.addEventListener('resize', updateActivePhoto)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', updateActivePhoto)
      window.removeEventListener('resize', updateActivePhoto)
    }
  }, [])

  return (
    <div className="scroll-background" aria-hidden="true">
      {SCROLL_PHOTOS.map((photo, index) => (
        <Image
          key={photo}
          src={photo}
          alt=""
          fill
          sizes="100vw"
          className={`scroll-background-image${index === activePhoto ? ' is-active' : ''}`}
          preload={index === 0}
        />
      ))}
      <div className="scroll-background-tint" />
    </div>
  )
}
