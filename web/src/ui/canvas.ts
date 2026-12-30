/** Matches a canvas to its size on screen, sharp on dense displays. */
export function fitCanvas(el: HTMLCanvasElement) {
  const { clientWidth: w, clientHeight: h } = el
  const dpr = Math.min(2, devicePixelRatio || 1)
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
    el.width = Math.round(w * dpr)
    el.height = Math.round(h * dpr)
  }
  return { w, h, dpr }
}

/** The part of the canvas the map may use, below the headline. */
export function area(el: HTMLElement) {
  return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }
}
