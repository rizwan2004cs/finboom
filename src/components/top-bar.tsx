"use client"

import { useState, useEffect, useRef } from "react"
import { useUser, useAuth } from "@/hooks/use-auth"
import { PanelLeftClose, PanelLeftOpen, LogOut, ChevronDown } from "lucide-react"
import { useSidebar } from "@/components/sidebar-context"
import { useProfile } from "@/hooks/use-profile"
import { NotificationBell } from "@/components/notification-bell"
import { SyncButton } from "@/components/offline-indicator"
import { ThemeToggle } from "@/components/theme-toggle"
import { useAppUpdate } from "@/components/offline-provider"
import { Tooltip } from "@/components/tooltip"
import Link from "@/components/hover-link"

export function TopBar() {
  const { collapsed, toggle } = useSidebar()
  const { user, isLoaded, isSignedIn } = useUser()
  const { signOut } = useAuth()
  const { profiles, activeProfile, switchProfile } = useProfile()
  const { triggerSync } = useAppUpdate()
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileSwitcherOpen, setProfileSwitcherOpen] = useState(false)
  const profileRef = useRef<HTMLDivElement>(null)
  const switcherRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!profileOpen && !profileSwitcherOpen) return
    function handleClick(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false)
      }
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setProfileSwitcherOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClick)
    return () => document.removeEventListener("mousedown", handleClick)
  }, [profileOpen, profileSwitcherOpen])

  return (
    <header className="sticky top-0 z-40 flex items-center justify-between h-14 px-4 lg:px-8 glass-elevated border-b border-ink-12">
      <div className="flex items-center gap-2 min-w-0">
        <div className="lg:hidden min-w-0">
          <p className="text-[15px] font-semibold tracking-[-0.3px] text-ink leading-tight truncate">
            {user ? `Hi, ${user.firstName || "there"}` : "FinBoom"}
          </p>
        </div>
        <Tooltip label={collapsed ? "Expand sidebar" : "Collapse sidebar"} side="bottom">
          <button
            onClick={toggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:flex p-2 rounded-lg hover:bg-ink-06 transition duration-200"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-[18px] h-[18px] text-ink-44" strokeWidth={1.5} />
            ) : (
              <PanelLeftClose className="w-[18px] h-[18px] text-ink-44" strokeWidth={1.5} />
            )}
          </button>
        </Tooltip>
      </div>
      
      <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
        {/* Profile Switcher */}
        {isSignedIn && profiles.length > 1 && activeProfile && (
          <div className="relative" ref={switcherRef}>
            <button
              onClick={() => setProfileSwitcherOpen(!profileSwitcherOpen)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl hover:bg-ink-06 transition text-[13px] font-medium text-ink"
            >
              <span className="max-w-[80px] truncate">{activeProfile.name}</span>
              <ChevronDown className="w-3.5 h-3.5 text-ink-44" />
            </button>
            {profileSwitcherOpen && (
              <div className="absolute right-0 top-full mt-2 w-44 overlay-panel overflow-hidden z-50">
                <div className="px-3 py-2 border-b border-ink-12">
                  <p className="text-[11px] font-medium text-ink-44 uppercase tracking-wider">Switch Profile</p>
                </div>
                {profiles.map(p => (
                  <button
                    key={p.id}
                    onClick={() => { switchProfile(p.id); setProfileSwitcherOpen(false) }}
                    className={`flex items-center gap-2 w-full px-3 py-2.5 text-left text-[13px] transition-colors ${
                      p.id === activeProfile.id
                        ? "text-ink bg-ink-06 font-medium"
                        : "text-ink-64 hover:bg-ink-06"
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: p.id === activeProfile.id ? "var(--accent)" : "transparent" }} />
                    <span className="truncate">{p.name}</span>
                    <span className="text-[10px] text-ink-44 ml-auto capitalize">{p.type}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <ThemeToggle />
        <SyncButton onSync={triggerSync} />
        <NotificationBell />
        
        {!isLoaded ? (
          <div className="w-8 h-8 rounded-full bg-ink-06" aria-hidden="true" />
        ) : isSignedIn ? (
          <div className="relative" ref={profileRef}>
            <button
              onClick={() => setProfileOpen(!profileOpen)}
              className="flex-shrink-0 rounded-full transition duration-200 hover:ring-2 hover:ring-ink-12"
            >
              {user?.imageUrl ? (
                <img src={user.imageUrl} alt="" className="w-8 h-8 max-w-none rounded-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-ink text-primary-foreground flex items-center justify-center text-sm font-medium">
                  {user?.firstName?.[0] || "?"}
                </div>
              )}
            </button>

            {profileOpen && (
              <div className="absolute right-0 top-full mt-2 w-56 overlay-panel overflow-hidden z-50">
                <div className="px-3.5 py-3 border-b border-ink-12">
                  <p className="text-[13px] font-medium text-ink truncate">
                    {user?.fullName || user?.firstName || "User"}
                  </p>
                  <p className="text-[11px] text-ink-44 truncate mt-0.5">
                    {user?.email || ""}
                  </p>
                </div>
                {/* Signing out is reversible, so it is not destructive and does
                    not take --loss. Red is reserved for real loss and for
                    actions that cannot be undone. */}
                <button
                  onClick={() => { setProfileOpen(false); signOut() }}
                  className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-left text-[13px] text-ink-64 hover:bg-ink-06 hover:text-ink transition-colors"
                >
                  <LogOut className="w-4 h-4 text-ink-44" strokeWidth={1.5} aria-hidden="true" />
                  <span>Log out</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <Link
            href="/login"
            className="px-4 py-1.5 text-sm font-medium text-primary-foreground bg-ink rounded-full hover:bg-ink-64 transition duration-200"
          >
            Sign In
          </Link>
        )}
      </div>
    </header>
  )
}
