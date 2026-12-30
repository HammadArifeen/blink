export type Shape = 'triangle' | 'bar' | 'hook' | 'diamond' | 'hex' | 'round' | 'plus' | 'arch' | 'star' | 'block'

/** Bodies on a 24-unit grid. The canvas and the menus draw from the same paths. */
export const BODY: Record<Shape, string> = {
  triangle: 'M12 2.5 22 20.5H2Z',
  bar: 'M6 2.5h12v19H6Z',
  hook: 'M3 21V12a9 9 0 1 1 9 9Z',
  diamond: 'M12 1.5 22.5 12 12 22.5 1.5 12Z',
  hex: 'M22 12 17 20.7H7L2 12 7 3.3h10Z',
  round: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z',
  plus: 'M8 2.5h8V8h5.5v8H16v5.5H8V16H2.5V8H8Z',
  arch: 'M3 21.5V11.5a9 9 0 0 1 18 0v10l-4.5-3-4.5 3-4.5-3Z',
  star: 'M12 1.5 14.8 6 20 4.2 18.6 9.4 23 12.5 18.4 15 19 20.3 14 18.7 12 23 9.8 18.7 4.8 20.2 5.6 15 1 12.4 5.5 9.4 4 4.2 9.2 6Z',
  block: 'M4 4h16v16H4Z',
}

/** Height of the eyes on that grid. */
export const EYE_Y: Record<Shape, number> = {
  triangle: 14.5,
  bar: 9,
  hook: 11.5,
  diamond: 11.5,
  hex: 11.5,
  round: 11,
  plus: 11.5,
  arch: 10.5,
  star: 12,
  block: 11,
}
export const EYE = { dx: 3.4, r: 2.9, pupil: 1.5, travel: 1.2 }
