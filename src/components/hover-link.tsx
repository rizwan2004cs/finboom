"use client"

import Link from "next/link"
import { useState, type ComponentProps } from "react"

/**
 * A Link that preloads its page only once the user points at, touches or tabs to it.
 *
 * Next preloads every link on screen. Each of ours passes the login check on the server, so
 * opening the dashboard cost dozens of server calls against the hosting limit.
 */
export default function HoverLink({ onMouseEnter, onTouchStart, onFocus, ...props }: ComponentProps<typeof Link>) {
  const [wanted, setWanted] = useState(false)
  return (
    <Link
      {...props}
      prefetch={wanted ? null : false}
      onMouseEnter={(e) => { setWanted(true); onMouseEnter?.(e) }}
      onTouchStart={(e) => { setWanted(true); onTouchStart?.(e) }}
      onFocus={(e) => { setWanted(true); onFocus?.(e) }}
    />
  )
}
