// Touch swipe-down-to-close ondersteuning voor alle modals (zonder normaal scrollen te blokkeren)
const INTERACTIVE_SELECTOR = 'input, select, textarea, button, a, summary, [role="slider"]';

export function shouldDismissOnSwipe({ dy, velocity, minDistance = 95, minFlickDistance = 45, minVelocity = 0.55 }) {
  if (dy >= minDistance) return true;
  if (dy >= minFlickDistance && velocity >= minVelocity) return true;
  return false;
}

export function attachModalSwipeClose(modalEl, backdropEl, onClose) {
  if (!modalEl || !backdropEl || typeof onClose !== 'function') return;
  if (modalEl.dataset.swipeCloseBound === 'true') return;
  modalEl.dataset.swipeCloseBound = 'true';

  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let currentDy = 0;
  let canDrag = false;
  let isDragging = false;
  let closing = false;
  let startedOnHeader = false;

  const resetStyles = () => {
    modalEl.style.transition = '';
    modalEl.style.transform = '';
    backdropEl.style.transition = '';
    backdropEl.style.opacity = '';
  };

  modalEl.addEventListener(
    'touchstart',
    (e) => {
      if (closing || e.touches.length !== 1) {
        canDrag = false;
        return;
      }
      if (e.target.closest?.(INTERACTIVE_SELECTOR)) {
        canDrag = false;
        return;
      }
      const touch = e.touches[0];
      startX = touch.clientX;
      startY = touch.clientY;
      startTime = Date.now();
      currentDy = 0;
      isDragging = false;
      startedOnHeader = Boolean(e.target.closest?.('.modal-header-sticky'));
      canDrag = startedOnHeader || modalEl.scrollTop <= 0;
    },
    { passive: true }
  );

  modalEl.addEventListener(
    'touchmove',
    (e) => {
      if (!canDrag || closing || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (!isDragging) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        // Alleen omlaag swipen overnemen; omhoog/zijwaarts blijft gewoon scrollen
        if (dy <= 0 || Math.abs(dy) < Math.abs(dx) * 1.2) {
          canDrag = false;
          return;
        }
        if (!startedOnHeader && modalEl.scrollTop > 0) {
          canDrag = false;
          return;
        }
        isDragging = true;
        modalEl.style.transition = 'none';
        backdropEl.style.transition = 'none';
      }

      if (dy <= 0) {
        currentDy = 0;
        modalEl.style.transform = 'translateY(0px)';
        backdropEl.style.opacity = '1';
        return;
      }

      e.preventDefault();
      currentDy = dy;
      modalEl.style.transform = `translateY(${dy}px)`;
      backdropEl.style.opacity = String(Math.max(0.25, 1 - dy / 360));
    },
    { passive: false }
  );

  const finishDrag = (cancelled = false) => {
    if (!isDragging || closing) {
      canDrag = false;
      isDragging = false;
      return;
    }
    const elapsed = Math.max(1, Date.now() - startTime);
    const velocity = currentDy / elapsed;
    const dismiss = !cancelled && shouldDismissOnSwipe({ dy: currentDy, velocity });

    canDrag = false;
    isDragging = false;

    if (dismiss) {
      closing = true;
      modalEl.style.transition = 'transform 0.18s cubic-bezier(0.32, 0.72, 0, 1)';
      backdropEl.style.transition = 'opacity 0.18s ease';
      modalEl.style.transform = 'translateY(100%)';
      backdropEl.style.opacity = '0';
      setTimeout(() => {
        onClose({ fromSwipe: true });
      }, 180);
    } else {
      modalEl.style.transition = 'transform 0.18s cubic-bezier(0.22, 1, 0.36, 1)';
      backdropEl.style.transition = 'opacity 0.18s ease';
      modalEl.style.transform = 'translateY(0px)';
      backdropEl.style.opacity = '1';
      setTimeout(() => {
        if (!closing) resetStyles();
      }, 190);
    }
  };

  modalEl.addEventListener('touchend', () => finishDrag(false), { passive: true });
  modalEl.addEventListener('touchcancel', () => finishDrag(true), { passive: true });
}
