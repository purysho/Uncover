export type IconName =
  | 'play'
  | 'eye'
  | 'undo'
  | 'reset'
  | 'shuffle'
  | 'prev'
  | 'next'
  | 'hint'
  | 'answer'
  | 'fullscreen'
  | 'exitFullscreen'
  | 'help'
  | 'exit'
  | 'pause'
  | 'stop'
  | 'plus'
  | 'trash'
  | 'copy'
  | 'up'
  | 'down'
  | 'close'
  | 'download'
  | 'upload'
  | 'globe'
  | 'sun'
  | 'moon'
  | 'grid'
  | 'image'
  | 'check'
  | 'pencil'
  | 'timer'
  | 'windows'
  | 'apple'
  | 'terminal'

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: 'false' as const,
  }
  switch (name) {
    case 'play':
      return <svg {...common}><path d="M7 4.8v14.4a1 1 0 0 0 1.5.86l11.2-7.2a1 1 0 0 0 0-1.72L8.5 3.94A1 1 0 0 0 7 4.8Z" fill="currentColor" stroke="none" /></svg>
    case 'eye':
      return <svg {...common}><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.8" /></svg>
    case 'undo':
      return <svg {...common}><path d="M9 5 4 10l5 5" /><path d="M4 10h10a5.5 5.5 0 0 1 0 11h-2" /></svg>
    case 'reset':
      return <svg {...common}><path d="M4 4v6h6" /><path d="M5.2 15a8 8 0 1 0 .7-8.4L4 10" /></svg>
    case 'shuffle':
      return <svg {...common}><path d="M3 6h3.5c4.5 0 6.5 12 11 12H21" /><path d="m17.5 14.5 3.5 3.5-3.5 3.5" /><path d="M3 18h3.5c1.7 0 3-1.7 4.2-4.1" /><path d="M13.8 9.8C14.9 7.6 16.2 6 17.5 6H21" /><path d="m17.5 2.5 3.5 3.5-3.5 3.5" /></svg>
    case 'prev':
      return <svg {...common}><path d="m14.5 6-6 6 6 6" /></svg>
    case 'next':
      return <svg {...common}><path d="m9.5 6 6 6-6 6" /></svg>
    case 'hint':
      return <svg {...common}><path d="M9 18h6" /><path d="M10 21h4" /><path d="M8.2 14.5a6 6 0 1 1 7.6 0c-.9.7-1.3 1.5-1.3 2.5h-5c0-1-.4-1.8-1.3-2.5Z" /></svg>
    case 'answer':
      return <svg {...common}><path d="m9.5 12 2 2 3.5-4" /><path d="M12 3 4.5 6v5.5c0 4.4 3.1 7.8 7.5 9.5 4.4-1.7 7.5-5.1 7.5-9.5V6L12 3Z" /></svg>
    case 'fullscreen':
      return <svg {...common}><path d="M8 3H3v5" /><path d="M16 3h5v5" /><path d="M8 21H3v-5" /><path d="M16 21h5v-5" /></svg>
    case 'exitFullscreen':
      return <svg {...common}><path d="M3 8h5V3" /><path d="M21 8h-5V3" /><path d="M3 16h5v5" /><path d="M21 16h-5v5" /></svg>
    case 'help':
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M9.6 9.2a2.5 2.5 0 1 1 3.7 2.3c-.9.5-1.3 1-1.3 2" /><circle cx="12" cy="17.2" r=".6" fill="currentColor" /></svg>
    case 'exit':
      return <svg {...common}><path d="M10 4H5v16h5" /><path d="M14 8l4 4-4 4" /><path d="M18 12H9" /></svg>
    case 'pause':
      return <svg {...common}><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" /><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" /></svg>
    case 'stop':
      return <svg {...common}><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none" /></svg>
    case 'plus':
      return <svg {...common}><path d="M12 5v14M5 12h14" /></svg>
    case 'trash':
      return <svg {...common}><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 13h10l1-13" /><path d="M10 11v5M14 11v5" /></svg>
    case 'copy':
      return <svg {...common}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>
    case 'up':
      return <svg {...common}><path d="m6 14 6-6 6 6" /></svg>
    case 'down':
      return <svg {...common}><path d="m6 10 6 6 6-6" /></svg>
    case 'close':
      return <svg {...common}><path d="M6 6l12 12M18 6 6 18" /></svg>
    case 'download':
      return <svg {...common}><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 20h16" /></svg>
    case 'upload':
      return <svg {...common}><path d="M12 16V4" /><path d="m7 9 5-5 5 5" /><path d="M4 20h16" /></svg>
    case 'globe':
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3Z" /></svg>
    case 'sun':
      return <svg {...common}><circle cx="12" cy="12" r="4" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></svg>
    case 'moon':
      return <svg {...common}><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" /></svg>
    case 'grid':
      return <svg {...common}><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>
    case 'image':
      return <svg {...common}><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="8.5" cy="9.5" r="1.5" /><path d="m4 17 5-4.5 3.5 3 3-2.5L20 17" /></svg>
    case 'check':
      return <svg {...common}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
    case 'pencil':
      return <svg {...common}><path d="m4 20 4.2-1 10.5-10.5a2.1 2.1 0 0 0-3-3L5.2 16 4 20Z" /><path d="m14 7 3 3" /></svg>
    case 'timer':
      return <svg {...common}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2" /><path d="M9 2h6" /></svg>
    case 'windows':
      return <svg {...common}><path d="M4 5.4 10.4 4.5v7H4v-6.1Zm0 7.1h6.4v7L4 18.6v-6.1Zm7.4-8.1L20 3.2v8.3h-8.6V4.4Zm0 8.1H20v8.3l-8.6-1.2v-7.1Z" fill="currentColor" stroke="none" /></svg>
    case 'apple':
      return <svg {...common}><path d="M15.9 12.7c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.7-1.3-.1-2.5.8-3.2.8-.7 0-1.7-.8-2.8-.7-1.4 0-2.8.8-3.5 2.1-1.5 2.6-.4 6.5 1.1 8.6.7 1 1.6 2.2 2.7 2.1 1.1 0 1.5-.7 2.8-.7s1.7.7 2.8.7c1.2 0 2-1 2.7-2.1.9-1.3 1.2-2.5 1.2-2.6-.1 0-2.6-1-2.6-3.3Z" fill="currentColor" stroke="none" /><path d="M13.8 6.2c.6-.7 1-1.7.9-2.7-.9 0-2 .6-2.6 1.3-.6.6-1 1.7-.9 2.6 1 .1 2-.5 2.6-1.2Z" fill="currentColor" stroke="none" /></svg>
    case 'terminal':
      return <svg {...common}><rect x="3" y="4" width="18" height="12.5" rx="2" /><path d="M8 20.5h8" /><path d="M12 16.5v4" /><path d="m7.5 8.2 2.3 2.1-2.3 2.1" /><path d="M11.4 12.6h3.6" /></svg>
  }
}
