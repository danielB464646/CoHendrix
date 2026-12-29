import { useEffect, useRef } from 'react'

interface PlayheadProps {
  /** Where playback is, in bars from the start of the sketch (2.5 is the
   * middle of bar 3), or `null` when nothing plays. */
  getPosition: () => number | null
}

/**
 * A line that moves over the tracks while the sketch plays. It goes inside the
 * grid's scrolling box, after the table. It moves the element directly, since
 * rendering the grid on every frame would be too slow.
 */
export default function Playhead({ getPosition }: PlayheadProps) {
  const line = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0
    function draw() {
      frame = requestAnimationFrame(draw)
      const element = line.current
      const box = element?.parentElement
      const position = getPosition()
      const headers = box?.querySelectorAll<HTMLElement>('thead th')
      const [names, first] = headers ?? []
      if (!element || !box || !first || position === null) {
        if (element) element.hidden = true
        return
      }
      // The grid may show only some bars; its headers say which.
      const shown = position - (Number(first.dataset.bar) - 1)
      const bar = Math.min(Math.floor(shown), headers!.length - 2)
      const header = headers![bar + 1]
      const body = box.querySelector('tbody')
      if (!header || !body) return
      const left =
        header.offsetLeft + Math.min(shown - bar, 1) * header.offsetWidth
      element.hidden = false
      element.style.transform = `translateX(${left}px)`
      element.style.height = `${body.offsetTop + body.offsetHeight}px`

      // Turn the page when the line leaves the visible bars.
      if (
        left < box.scrollLeft + names.offsetWidth ||
        left > box.scrollLeft + box.clientWidth
      ) {
        box.scrollLeft = left - names.offsetWidth
      }
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [getPosition])

  return <div ref={line} className="playhead" data-testid="playhead" hidden />
}
