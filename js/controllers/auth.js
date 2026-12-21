// PIN-login controller (brute-force cooldown, PIN-invoer & loginscherm bindings)
import { setSavedSessionPlayerId, store } from '../store.js';
import { getPlayersMap } from '../ui/utils.js';

export function persistPinGuard(ui) {
  try {
    localStorage.setItem('tw_pin_fails', String(ui.pinFailedAttempts));
    localStorage.setItem('tw_pin_lock', String(ui.pinLockedUntil));
  } catch {
    // negeer opslagfouten in private browsing
  }
}

export function clearPinLockTimer(ui) {
  if (ui.pinLockTimer) {
    clearInterval(ui.pinLockTimer);
    ui.pinLockTimer = null;
  }
}

export function startPinLockCountdown(ui, render) {
  clearPinLockTimer(ui);
  ui.pinLockTimer = setInterval(() => {
    if (Date.now() >= ui.pinLockedUntil) {
      clearPinLockTimer(ui);
      ui.pinLockedUntil = 0;
      ui.pinError = '';
      persistPinGuard(ui);
    }
    if (!ui.currentUserId && ui.pinPlayerId) render();
    else clearPinLockTimer(ui);
  }, 1000);
}

function updatePinUiInPlace(ui, { verifying = false, shakeError = false } = {}) {
  if (typeof document === 'undefined') return false;
  const dotsEl = document.querySelector('.pin-dots');
  if (!dotsEl) return false;

  const dots = dotsEl.querySelectorAll('.pin-dot');
  dotsEl.setAttribute('aria-label', `${ui.pinBuffer.length} van 4 cijfers ingevuld`);
  dotsEl.classList.toggle('is-verifying', Boolean(verifying));
  if (shakeError) {
    dotsEl.classList.remove('is-error');
    void dotsEl.offsetWidth;
    dotsEl.classList.add('is-error');
  } else if (ui.pinBuffer.length > 0) {
    dotsEl.classList.remove('is-error');
  }
  dots.forEach((dot, i) => {
    dot.classList.toggle('filled', i < ui.pinBuffer.length);
  });

  const errorEl = document.querySelector('.pin-error');
  if (errorEl) {
    const isLocked = Date.now() < ui.pinLockedUntil;
    const lockSecs = Math.max(0, Math.ceil((ui.pinLockedUntil - Date.now()) / 1000));
    if (isLocked) {
      errorEl.classList.remove('is-verifying');
      errorEl.textContent = `Te veel foute pogingen. Wacht ${lockSecs}s.`;
    } else if (verifying) {
      errorEl.classList.add('is-verifying');
      errorEl.textContent = 'Controleren...';
    } else {
      errorEl.classList.remove('is-verifying');
      errorEl.textContent = ui.pinError || '';
    }
  }

  const isLocked = Date.now() < ui.pinLockedUntil;
  document.querySelectorAll('[data-pin-digit], #btn-pin-del').forEach((btn) => {
    btn.disabled = isLocked || Boolean(verifying);
  });
  return true;
}

export async function handlePinDigit(digit, { ui, render, withAction, reloadData, showToast }) {
  if (Date.now() < ui.pinLockedUntil) return;
  if (ui.pinVerifying) return;
  if (ui.pinBuffer.length >= 4) return;
  ui.pinBuffer += digit;
  ui.pinError = '';
  try { navigator.vibrate?.(8); } catch { /* negeer */ }
  if (!updatePinUiInPlace(ui)) render();

  if (ui.pinBuffer.length !== 4) return;

  const player = getPlayersMap(ui.state).get(ui.pinPlayerId);
  const entered = ui.pinBuffer;

  if (!player.hasPin) {
    if (!ui.pinSetupFirst) {
      ui.pinSetupFirst = entered;
      ui.pinBuffer = '';
      render();
      return;
    }
    if (ui.pinSetupFirst !== entered) {
      ui.pinSetupFirst = null;
      ui.pinBuffer = '';
      ui.pinError = 'Pincodes kwamen niet overeen. Probeer opnieuw.';
      if (!updatePinUiInPlace(ui, { shakeError: true })) render();
      return;
    }
    ui.pinVerifying = true;
    updatePinUiInPlace(ui, { verifying: true });
    await withAction(async () => {
      try {
        await store.setPlayerPin(ui.state, player.id, entered);
        if (ui.state.mode === 'local') setSavedSessionPlayerId(player.id);
        ui.currentUserId = player.id;
        ui.pinPlayerId = null;
        ui.pinBuffer = '';
        ui.pinSetupFirst = null;
        ui.pinFailedAttempts = 0;
        ui.pinLockedUntil = 0;
        persistPinGuard(ui);
        clearPinLockTimer(ui);
        await reloadData(true, true);
        showToast(`Welkom ${player.shortName}.`);
      } finally {
        ui.pinVerifying = false;
      }
    });
    return;
  }

  ui.pinVerifying = true;
  updatePinUiInPlace(ui, { verifying: true });
  await withAction(async () => {
    try {
      const ok = await store.verifyPlayerPin(ui.state, player.id, entered);
      if (ok) {
        if (ui.state.mode === 'local') setSavedSessionPlayerId(player.id);
        ui.currentUserId = player.id;
        ui.pinPlayerId = null;
        ui.pinBuffer = '';
        ui.pinFailedAttempts = 0;
        ui.pinLockedUntil = 0;
        persistPinGuard(ui);
        clearPinLockTimer(ui);
        await reloadData(true, true);
      } else {
        ui.pinBuffer = '';
        ui.pinFailedAttempts += 1;
        if (ui.pinFailedAttempts >= 5) {
          ui.pinLockedUntil = Date.now() + 30000;
          ui.pinFailedAttempts = 0;
          startPinLockCountdown(ui, render);
        }
        persistPinGuard(ui);
        ui.pinError = 'Verkeerde pincode.';
        ui.pinVerifying = false;
        try { navigator.vibrate?.([20, 40, 20]); } catch { /* negeer */ }
        if (!updatePinUiInPlace(ui, { verifying: false, shakeError: true })) render();
      }
    } catch (err) {
      ui.pinVerifying = false;
      ui.pinBuffer = '';
      if (!updatePinUiInPlace(ui, { verifying: false })) render();
      throw err;
    } finally {
      ui.pinVerifying = false;
    }
  });
}

export function bindLoginEvents(ctx) {
  const { ui, render } = ctx;

  document.getElementById('btn-toggle-login-guests')?.addEventListener('click', () => {
    ui.loginGuestsOpen = !ui.loginGuestsOpen;
    render();
  });

  document.querySelectorAll('[data-login-player]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.pinPlayerId = btn.dataset.loginPlayer;
      ui.pinBuffer = '';
      ui.pinSetupFirst = null;
      ui.pinError = '';
      ui.pinVerifying = false;
      render();
    });
  });

  document.getElementById('btn-pin-back')?.addEventListener('click', () => {
    ui.pinPlayerId = null;
    ui.pinBuffer = '';
    ui.pinSetupFirst = null;
    ui.pinError = '';
    ui.pinVerifying = false;
    render();
  });

  const bindFastTap = (el, handler) => {
    if (!el) return;
    let lastPointerAt = 0;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (el.disabled) return;
      lastPointerAt = Date.now();
      e.preventDefault();
      el.classList.add('is-pressed');
      handler();
    });
    const clearPressed = () => el.classList.remove('is-pressed');
    el.addEventListener('pointerup', clearPressed);
    el.addEventListener('pointerleave', clearPressed);
    el.addEventListener('pointercancel', clearPressed);
    el.addEventListener('click', (e) => {
      if (Date.now() - lastPointerAt < 450) {
        e.preventDefault();
        return;
      }
      if (!el.disabled) handler();
    });
  };

  bindFastTap(document.getElementById('btn-pin-del'), () => {
    if (ui.pinVerifying || ui.pinBuffer.length === 0) return;
    ui.pinBuffer = ui.pinBuffer.slice(0, -1);
    ui.pinError = '';
    if (!updatePinUiInPlace(ui)) render();
  });

  document.querySelectorAll('[data-pin-digit]').forEach((btn) => {
    bindFastTap(btn, () => handlePinDigit(btn.dataset.pinDigit, ctx));
  });
}
