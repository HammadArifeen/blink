import { useSyncExternalStore } from 'react'

/** A touch screen held upright. The same words are in index.css. */
export const upright = matchMedia('(pointer: coarse) and (orientation: portrait)')

const watch = (tell: () => void) => {
  upright.addEventListener('change', tell)
  return () => upright.removeEventListener('change', tell)
}

/** Whether maps are shown turned, so the squad runs up the screen. */
export const useUpright = () => useSyncExternalStore(watch, () => upright.matches)
