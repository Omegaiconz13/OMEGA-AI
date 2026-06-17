'use client'

import * as React from 'react'
import { Moon, Sun, Monitor, Palette, Check } from 'lucide-react'
import { useTheme } from 'next-themes'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

export const CUSTOM_THEMES = [
  { id: 'pine', label: 'Pine / Mint', colors: ['#033C20', '#BBE1BB'] },
  { id: 'onyx', label: 'Onyx / Spring', colors: ['#07191E', '#02F5A1'] },
  { id: 'plum', label: 'Plum / Orchid', colors: ['#09030A', '#FBB0E9'] },
  { id: 'blueyellow', label: 'Blue / Yellow', colors: ['#011F7B', '#FFBA09'] },
  { id: 'redcream', label: 'Red / Cream', colors: ['#AB1509', '#FFF7D3'] },
  { id: 'navysky', label: 'Navy / Sky', colors: ['#003152', '#ADDFF1'] },
] as const

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => setMounted(true), [])

  if (!mounted) {
    return (
      <Button variant="ghost" size="icon" className={cn('h-8 w-8', className)} disabled>
        <Sun className="h-4 w-4" />
      </Button>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={cn('h-8 w-8', className)}>
          <Palette className="h-4 w-4" />
          <span className="sr-only">Toggle theme</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel className="text-xs">Standard</DropdownMenuLabel>
        <DropdownMenuItem onClick={() => setTheme('light')}>
          <Sun className="h-4 w-4 mr-2" />
          Light
          {theme === 'light' && <Check className="h-3 w-3 ml-auto" />}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme('dark')}>
          <Moon className="h-4 w-4 mr-2" />
          Dark
          {theme === 'dark' && <Check className="h-3 w-3 ml-auto" />}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme('system')}>
          <Monitor className="h-4 w-4 mr-2" />
          System
          {theme === 'system' && <Check className="h-3 w-3 ml-auto" />}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs">Custom Themes</DropdownMenuLabel>
        {CUSTOM_THEMES.map((t) => (
          <DropdownMenuItem key={t.id} onClick={() => setTheme(t.id)}>
            <div className="flex items-center gap-2 mr-2">
              <div className="flex h-4 w-4 rounded overflow-hidden border border-border">
                <div className="w-1/2" style={{ background: t.colors[0] }} />
                <div className="w-1/2" style={{ background: t.colors[1] }} />
              </div>
            </div>
            {t.label}
            {theme === t.id && <Check className="h-3 w-3 ml-auto" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
