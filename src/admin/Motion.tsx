"use client"

import { useNav, usePreferences, useWindowInfo } from "@payloadcms/ui"
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { nameControls } from "./names"

// Payload hides the menu up to 1440px, which includes most laptops. Keep it open
// wherever it fits beside the page, unless this person closed it.
export function Shell({ children }: { children: ReactNode }) {
  const { setNavOpen } = useNav()
  const { getPreference } = usePreferences()
  const { breakpoints } = useWindowInfo()
  const laptop = breakpoints.l === true && breakpoints.m === false
  useEffect(nameControls, [])
  useEffect(() => {
    if (!laptop) return
    let active = true
    getPreference<{ open?: boolean }>("nav")
      .catch(() => null)
      .then((nav) => {
        if (active) setNavOpen(nav?.open ?? true)
      })
    return () => {
      active = false
    }
  }, [laptop, getPreference, setNavOpen])
  return children
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

// Content is visible by default. Only hide what is still below the fold, so a
// failed script or a printed page never leaves a blank section.
export function Reveal({
  children,
  className,
  label,
  step = 0,
}: {
  children: ReactNode
  className?: string
  label?: string
  step?: number
}) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const node = ref.current
    if (!node || reducedMotion() || node.getBoundingClientRect().top < window.innerHeight) return
    node.dataset.reveal = "waiting"
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        node.dataset.reveal = "shown"
        observer.disconnect()
      },
      { threshold: 0.12 }
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      delete node.dataset.reveal
    }
  }, [])
  return (
    <section
      ref={ref}
      className={className}
      aria-label={label}
      style={{ "--step": step } as React.CSSProperties}
    >
      {children}
    </section>
  )
}

export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value)
  useEffect(() => {
    if (value < 2 || reducedMotion()) return
    const start = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      const progress = Math.min(1, (now - start) / 900)
      setShown(Math.round(value * (1 - (1 - progress) ** 3)))
      if (progress < 1) frame = requestAnimationFrame(tick)
    })
    return () => {
      cancelAnimationFrame(frame)
      setShown(value)
    }
  }, [value])
  return (
    <>
      <span aria-hidden="true">{shown.toLocaleString("en-US")}</span>
      <span className="visually-hidden">{value}</span>
    </>
  )
}

const never = () => () => {}

// The server does not know the reader's time zone. Start with head office time,
// then match the local times shown in Payload's own lists.
export function LocalDate({ value }: { value: string }) {
  const format = (timeZone?: string) =>
    new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone,
    }).format(new Date(value))
  const text = useSyncExternalStore(
    never,
    () => format(),
    () => format("America/New_York")
  )
  return <time dateTime={value}>{text}</time>
}
