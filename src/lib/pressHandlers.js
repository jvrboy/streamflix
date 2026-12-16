// Long-press (touch) and right-click (mouse) handlers for poster cards.
//
// Cards are plain <article onClick> elements, so a long press has to do two
// things: fire the menu, and swallow the click that the browser sends when the
// finger lifts. `consumeClick()` is that swallow — cards call it first thing in
// their onClick and bail out when it returns true.
const HOLD_MS = 450;

export function createPressHandlers(item, open) {
  let timer = 0;
  let fired = false;
  let originX = 0;
  let originY = 0;

  const clear = () => {
    if (timer) window.clearTimeout(timer);
    timer = 0;
  };

  const fire = () => {
    clear();
    fired = true;
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(8);
      } catch (error) {
        /* vibration is a nicety, never a requirement */
      }
    }
    open(item);
  };

  const events = {
    onPointerDown(event) {
      // ignore right/middle mouse buttons — those get the context menu instead
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      // scrolling a shelf must not count as a hold
      fired = false;
      originX = event.clientX;
      originY = event.clientY;
      clear();
      timer = window.setTimeout(fire, HOLD_MS);
    },
    onPointerMove(event) {
      if (!timer) return;
      // a drag cancels the hold — shelves scroll horizontally, and a scroll is
      // not a long press no matter which pointer type produced it
      const moved = Math.abs(event.clientX - originX) + Math.abs(event.clientY - originY);
      if (moved > 6) clear();
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu(event) {
      event.preventDefault();
      clear();
      fired = false; // no synthetic click follows a context menu
      open(item);
    },
  };

  return {
    // spread these onto the card element
    events,
    // cards call this first in their onClick so a hold never opens two things
    consumeClick() {
      if (!fired) return false;
      fired = false;
      return true;
    },
  };
}

export default createPressHandlers;
