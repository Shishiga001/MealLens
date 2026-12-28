import { useLayoutEffect } from 'react'

// Safari may pan the visual viewport without resizing the page. Pin the
// dialog to that rectangle, leaving zoomed pages under the user's control.
export function useViewport() {
  useLayoutEffect(() => {
    const root = document.documentElement
    const view = window.visualViewport
    const nav = document.querySelector('nav')
    const navSize = new ResizeObserver(() => {
      const height =
        getComputedStyle(nav).position === 'fixed' ? nav.offsetHeight : 0
      root.style.setProperty('--nav-height', height + 'px')
    })
    navSize.observe(nav)
    let frame,
      reveal = false
    function update(event) {
      reveal ||= event?.type !== 'scroll'
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const normal = view && Math.abs(view.scale - 1) < 0.01
        const height = normal ? view.height : innerHeight
        const top = normal ? view.offsetTop : 0
        root.style.setProperty('--visible-height', height + 'px')
        root.style.setProperty('--visible-top', top + 'px')
        root.toggleAttribute('data-short', height < 460)
        const active = document.activeElement
        const editing = active?.matches(
          'input:not([type=checkbox]):not([type=file]),textarea,select',
        )
        root.toggleAttribute(
          'data-keyboard',
          !!(editing && normal && height < innerHeight - 100),
        )
        const focusChanged = reveal
        reveal = false
        if (!editing || !normal || !focusChanged) return
        const box = active.getBoundingClientRect()
        const dialog = active.closest('dialog')
        const header = dialog?.querySelector('header')
        const footer = dialog?.querySelector('.plan-actions,.sticky-save')
        const sticky = (el) => el && getComputedStyle(el).position === 'sticky'
        const start = sticky(header)
          ? header.getBoundingClientRect().bottom
          : top
        const end = sticky(footer)
          ? Math.min(top + height, footer.getBoundingClientRect().top)
          : top + height
        if (box.top < start + 8 || box.bottom > end - 8)
          active.scrollIntoView({ block: 'center', inline: 'nearest' })
      })
    }
    update()
    const events = [
      [window, 'resize'],
      [view, 'resize'],
      [view, 'scroll'],
      [document, 'focusin'],
      [document, 'focusout'],
    ]
    for (const [target, event] of events)
      target?.addEventListener(event, update)
    return () => {
      cancelAnimationFrame(frame)
      navSize.disconnect()
      for (const [target, event] of events)
        target?.removeEventListener(event, update)
    }
  }, [])
}
