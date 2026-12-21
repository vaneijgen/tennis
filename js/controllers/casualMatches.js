// Losse enkelwedstrijden controller (buiten Fantasy, wel in Competitie -> Enkels & Stats)
import { formatLocalISO, parseISODate } from '../data/defaultData.js';
import { store } from '../store.js';
import { getCurrentUser, getPlayersMap } from '../ui/utils.js';

export function openNewCasualMatchModal({ ui, render, captureFocusDescriptor }) {
  const players = ui.state.players || [];
  const userId = getCurrentUser(ui)?.id || players[0]?.id || '';
  const otherId = players.find((p) => p.id !== userId)?.id || '';
  ui.lastModalTriggerSelector = captureFocusDescriptor();
  ui.modal = {
    type: 'casualMatch',
    payload: {
      id: null,
      playedAt: formatLocalISO(),
      playerAId: userId,
      playerBId: otherId,
      sets: [{ a: 6, b: 4 }],
      activeSetIdx: 0,
    },
  };
  render();
}

export function bindCasualMatchEvents({
  ui,
  bindOnce,
  render,
  withAction,
  showToast,
  openConfirmModal,
  captureFocusDescriptor,
  restoreFocusAfterModal,
  syncRouteHash,
}) {
  bindOnce(document.getElementById('btn-add-casual-match'), 'click', () => {
    openNewCasualMatchModal({ ui, render, captureFocusDescriptor });
  });

  document.querySelectorAll('[data-edit-casual]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      const existing = (ui.state.casualMatches || []).find((m) => m.id === btn.dataset.editCasual);
      if (!existing) return;
      const sets = Array.isArray(existing.sets) && existing.sets.length > 0
        ? existing.sets.map((s) => ({ ...s }))
        : [{ a: existing.scoreA ?? 6, b: existing.scoreB ?? 4 }];
      ui.lastModalTriggerSelector = captureFocusDescriptor();
      ui.modal = {
        type: 'casualMatch',
        payload: {
          id: existing.id,
          playedAt: existing.playedAt,
          playerAId: existing.playerAId,
          playerBId: existing.playerBId,
          createdBy: existing.createdBy || null,
          sets,
          activeSetIdx: sets.length - 1,
        },
      };
      render();
    });
  });

  document.querySelectorAll('[data-delete-casual]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      const id = btn.dataset.deleteCasual;
      const existing = (ui.state.casualMatches || []).find((m) => m.id === id);
      if (!existing) return;
      const pMap = getPlayersMap(ui.state);
      const labelA = pMap.get(existing.playerAId)?.shortName || 'Speler A';
      const labelB = pMap.get(existing.playerBId)?.shortName || 'Speler B';
      openConfirmModal({
        title: 'Losse enkel verwijderen?',
        message: `Wil je de enkel tussen ${labelA} en ${labelB} verwijderen?`,
        confirmLabel: 'Verwijderen',
        onConfirm: () =>
          withAction(async () => {
            await store.deleteCasualMatch(ui.state, id);
            showToast('Losse enkel verwijderd.');
            render();
          }),
      });
    });
  });

  const syncLiveCasualFields = () => {
    if (ui.modal?.type !== 'casualMatch') return;
    const dateEl = document.getElementById('casual-date-input');
    if (dateEl?.value && parseISODate(dateEl.value)) {
      ui.modal.payload.playedAt = dateEl.value;
    }
    const aEl = document.getElementById('casual-player-a');
    if (aEl?.value) ui.modal.payload.playerAId = aEl.value;
    const bEl = document.getElementById('casual-player-b');
    if (bEl?.value) ui.modal.payload.playerBId = bEl.value;
  };

  bindOnce(document.getElementById('casual-player-a'), 'change', (e) => {
    if (ui.modal?.type !== 'casualMatch') return;
    syncLiveCasualFields();
    ui.modal.payload.playerAId = e.target.value;
    render();
  });

  bindOnce(document.getElementById('casual-player-b'), 'change', (e) => {
    if (ui.modal?.type !== 'casualMatch') return;
    syncLiveCasualFields();
    ui.modal.payload.playerBId = e.target.value;
    render();
  });

  const dateInput = document.getElementById('casual-date-input');
  bindOnce(dateInput, 'input', (e) => {
    if (ui.modal?.type !== 'casualMatch') return;
    if (parseISODate(e.target.value)) ui.modal.payload.playedAt = e.target.value;
  });
  bindOnce(dateInput, 'change', (e) => {
    if (ui.modal?.type !== 'casualMatch') return;
    if (parseISODate(e.target.value)) ui.modal.payload.playedAt = e.target.value;
  });

  document.querySelectorAll('[data-casual-select-set]').forEach((el) => {
    bindOnce(el, 'click', (e) => {
      if (e.target.closest('button')) return;
      if (ui.modal?.type !== 'casualMatch') return;
      ui.modal.payload.activeSetIdx = Number(el.dataset.casualSelectSet);
      render();
    });
  });

  bindOnce(document.getElementById('btn-casual-add-set'), 'click', () => {
    if (ui.modal?.type !== 'casualMatch') return;
    const sets = ui.modal.payload.sets;
    if (sets.length >= 3) return;
    sets.push({ a: 0, b: 0 });
    ui.modal.payload.activeSetIdx = sets.length - 1;
    render();
  });

  document.querySelectorAll('[data-casual-remove-set]').forEach((btn) => {
    bindOnce(btn, 'click', (e) => {
      e.stopPropagation();
      if (ui.modal?.type !== 'casualMatch') return;
      const idx = Number(btn.dataset.casualRemoveSet);
      const sets = ui.modal.payload.sets;
      if (idx > 0 && idx < sets.length) {
        sets.splice(idx, 1);
        ui.modal.payload.activeSetIdx = Math.min(ui.modal.payload.activeSetIdx, sets.length - 1);
        render();
      }
    });
  });

  document.querySelectorAll('[data-casual-preset-score]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      if (ui.modal?.type !== 'casualMatch') return;
      const [a, b] = btn.dataset.casualPresetScore.split('-').map(Number);
      const sets = ui.modal.payload.sets;
      const idx = Math.min(ui.modal.payload.activeSetIdx ?? 0, sets.length - 1);
      sets[idx] = { a, b };
      render();
    });
  });

  document.querySelectorAll('[data-casual-step-score]').forEach((btn) => {
    bindOnce(btn, 'click', (e) => {
      e.stopPropagation();
      if (ui.modal?.type !== 'casualMatch') return;
      const side = btn.dataset.casualStepScore;
      const idx = Number(btn.dataset.setIdx ?? 0);
      const delta = Number(btn.dataset.delta);
      const sets = ui.modal.payload.sets;
      if (!sets[idx]) return;
      ui.modal.payload.activeSetIdx = idx;
      if (side === 'a') {
        sets[idx].a = Math.max(0, Math.min(20, sets[idx].a + delta));
      } else {
        sets[idx].b = Math.max(0, Math.min(20, sets[idx].b + delta));
      }
      render();
    });
  });

  bindOnce(document.getElementById('btn-confirm-casual-match'), 'click', () =>
    withAction(async () => {
      if (ui.modal?.type !== 'casualMatch') return;
      const playerAId = document.getElementById('casual-player-a')?.value || ui.modal.payload.playerAId;
      const playerBId = document.getElementById('casual-player-b')?.value || ui.modal.payload.playerBId;
      const playedAt = (document.getElementById('casual-date-input')?.value || ui.modal.payload.playedAt || '').trim();

      if (!playerAId || !playerBId || playerAId === playerBId) {
        showToast('Kies twee verschillende spelers.', true);
        return;
      }
      if (!parseISODate(playedAt)) {
        showToast('Kies een geldige datum.', true);
        return;
      }

      const finalSets = ui.modal.payload.sets.filter((s, idx) => idx === 0 || s.a > 0 || s.b > 0);
      const isEdit = Boolean(ui.modal.payload.id);
      await store.saveCasualMatch(ui.state, {
        id: ui.modal.payload.id || null,
        playedAt,
        playerAId,
        playerBId,
        sets: finalSets,
        createdBy: ui.modal.payload.createdBy || getCurrentUser(ui)?.id || null,
      });
      ui.modal = null;
      if (!isEdit && (ui.activeTab !== 'competitie' || ui.competitieSubTab !== 'enkels')) {
        ui.activeTab = 'competitie';
        ui.competitieSubTab = 'enkels';
        syncRouteHash?.(false);
        showToast('Losse enkel toegevoegd.');
        render({ scrollTop: true, scrollBehavior: 'instant' });
        return;
      }
      showToast(isEdit ? 'Losse enkel bijgewerkt.' : 'Losse enkel toegevoegd.');
      render();
      restoreFocusAfterModal();
    })
  );
}
