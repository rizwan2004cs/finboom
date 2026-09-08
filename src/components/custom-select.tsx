"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import { createPortal } from "react-dom"
import { ChevronDown } from "lucide-react"

interface Option {
  value: string
  label: string
}

interface CustomSelectProps {
  value: string
  onChange: (value: string) => void
  options: Option[]
  placeholder?: string
  className?: string
  required?: boolean
  variant?: "default" | "glass"
  /** Show a type-to-filter box at the top of the dropdown (e.g. "sb" → "SBI savings"). */
  searchable?: boolean
}

export function CustomSelect({ value, onChange, options, placeholder, className = "", required, variant = "default", searchable }: CustomSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const triggerRef = useRef<HTMLButtonElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0, openUp: false })

  const updatePos = useCallback(() => {
    if (!triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom
    const spaceAbove = rect.top
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow
    setPos({
      top: openUp ? rect.top : rect.bottom + 4,
      left: rect.left,
      width: rect.width,
      openUp,
    })
  }, [])

  useEffect(() => {
    if (!open) return
    updatePos()
    window.addEventListener("scroll", updatePos, true)
    window.addEventListener("resize", updatePos)
    return () => {
      window.removeEventListener("scroll", updatePos, true)
      window.removeEventListener("resize", updatePos)
    }
  }, [open, updatePos])

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      const t = e.target as Node
      if (triggerRef.current?.contains(t) || dropdownRef.current?.contains(t)) return
      setOpen(false)
      setQuery("")
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [open])

  const selected = options.find(o => o.value === value)
  const trimmed = query.trim().toLowerCase()
  const visible = searchable && trimmed
    ? options.filter(o => o.label.toLowerCase().includes(trimmed))
    : options

  // Every close path also clears the filter so the dropdown reopens unfiltered.
  function close() {
    setOpen(false)
    setQuery("")
  }

  function select(option: Option) {
    onChange(option.value)
    close()
  }

  return (
    <>
      <div className={`relative ${className}`}>
        <button
          ref={triggerRef}
          type="button"
          onClick={() => (open ? close() : setOpen(true))}
          className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm text-left focus:outline-none focus:ring-2 focus:ring-accent/30 dark:focus:ring-white/10 ${
            variant === "glass"
              ? "bg-surface/[0.08] border border-black/[0.08] dark:border-white/[0.08]"
              : "bg-surface-sunken"
          }`}
        >
          <span className={selected ? "text-ink" : "text-ink-44"}>
            {selected ? selected.label : placeholder || "Select..."}
          </span>
          <ChevronDown className={`w-4 h-4 text-ink-44 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {required && <input type="text" value={value} required className="sr-only" tabIndex={-1} readOnly />}
      </div>

      {open && typeof document !== "undefined" && createPortal(
        <div
          ref={dropdownRef}
          className="fixed bg-surface rounded-xl shadow-2xl border border-black/[0.08] dark:border-white/[0.08] max-h-52 overflow-y-auto overscroll-contain"
          style={{
            zIndex: 99999,
            top: pos.openUp ? undefined : pos.top,
            bottom: pos.openUp ? `${window.innerHeight - pos.top + 4}px` : undefined,
            left: pos.left,
            width: pos.width,
          }}
        >
          {searchable && (
            <div className="sticky top-0 p-2 bg-surface border-b border-black/[0.06] dark:border-white/[0.08]">
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  // Enter picks the top match — type "sb", hit Enter, done.
                  if (e.key === "Enter") {
                    e.preventDefault()
                    if (visible.length > 0) select(visible[0])
                  } else if (e.key === "Escape") {
                    close()
                  }
                }}
                placeholder="Type to search..."
                className="w-full px-3 py-2 rounded-lg bg-surface-sunken border-0 text-sm text-ink placeholder:text-ink-44 focus:outline-none focus:ring-2 focus:ring-accent/30 dark:focus:ring-white/10"
              />
            </div>
          )}
          {visible.length === 0 ? (
            <div className="px-4 py-3 text-sm text-ink-44">
              {options.length === 0 ? "No options" : "No matches"}
            </div>
          ) : visible.map(option => (
            <button
              key={option.value}
              type="button"
              onClick={() => select(option)}
              className={`w-full px-4 py-2.5 text-sm text-left transition-colors first:rounded-t-xl last:rounded-b-xl ${
                option.value === value
                  ? "bg-surface-sunken font-medium text-ink"
                  : "text-ink hover:bg-surface-sunken"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>,
        document.body
      )}
    </>
  )
}
