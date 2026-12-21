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

export async function handlePinDigit(digit, { ui, render, withAction, reloadData, showToast }) {
  if (Date.now() < ui.pinLockedUntil) return;
  if (ui.pinBuffer.length >= 4) return;
  ui.pinBuffer += digit;
  ui.pinError = '';
  render();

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
      render();
      return;
    }
    await withAction(async () => {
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
    });
    return;
  }

  await withAction(async () => {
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
      render();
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
      render();
    });
  });

  document.getElementById('btn-pin-back')?.addEventListener('click', () => {
    ui.pinPlayerId = null;
    ui.pinBuffer = '';
    ui.pinSetupFirst = null;
    ui.pinError = '';
    render();
  });

  document.getElementById('btn-pin-del')?.addEventListener('click', () => {
    ui.pinBuffer = ui.pinBuffer.slice(0, -1);
    ui.pinError = '';
    render();
  });

  document.querySelectorAll('[data-pin-digit]').forEach((btn) => {
    btn.addEventListener('click', () => handlePinDigit(btn.dataset.pinDigit, ctx));
  });
}
