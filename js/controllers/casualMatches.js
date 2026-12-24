// Losse enkelwedstrijden controller (buiten Fantasy, wel in Competitie -> Enkels & Stats)
import { formatLocalISO, parseISODate } from '../data/defaultData.js';
import { store } from '../store.js';
import {
  canUserConfirmCasualMatch,
  getCurrentUser,
  getPlayersMap,
  requiresCasualConfirmation,
} from '../ui/utils.js';

export function openNewCasualMatchModal({ ui, render, captureFocusDescriptor }) {
  const userId = getCurrentUser(ui)?.id || ui.state.players?.[0]?.id || '';
  ui.lastModalTriggerSelector = captureFocusDescriptor();
  ui.modal = {
    type: 'casualMatch',
    payload: {
      id: null,
      playedAt: formatLocalISO(),
      playerAId: userId,
      playerBId: '',
      sets: [{ a: null, b: null }],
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

  document.querySelectorAll('[data-confirm-casual]').forEach((btn) => {
    bindOnce(btn, 'click', () =>
      withAction(async () => {
        const id = btn.dataset.confirmCasual;
        const userId = getCurrentUser(ui)?.id;
        if (!id || !userId) return;
        await store.confirmCasualMatch(ui.state, id, userId);
        showToast('Score bevestigd!');
        if (ui.modal?.type === 'notifications') {
          const remaining = (ui.state.casualMatches || []).filter((cm) =>
            canUserConfirmCasualMatch(cm, userId)
          ).length;
          if (remaining === 0) {
            ui.modal = null;
          }
        }
        render();
      })
    );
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
            if (ui.modal?.type === 'confirm' || ui.modal?.type === 'casualMatch') ui.modal = null;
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
    if (aEl) ui.modal.payload.playerAId = aEl.value;
    const bEl = document.getElementById('casual-player-b');
    if (bEl) ui.modal.payload.playerBId = bEl.value;
  };

  bindOnce(document.getElementById('casual-player-a'), 'change', (e) => {
    if (ui.modal?.type !== 'casualMatch') return;
    syncLiveCasualFields();
    ui.modal.payload.playerAId = e.target.value;
    if (ui.modal.payload.playerBId === e.target.value) {
      ui.modal.payload.playerBId = '';
    }
    e.target.blur?.();
    render();
  });

  bindOnce(document.getElementById('casual-player-b'), 'change', (e) => {
    if (ui.modal?.type !== 'casualMatch') return;
    syncLiveCasualFields();
    ui.modal.payload.playerBId = e.target.value;
    e.target.blur?.();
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
    sets.push({ a: null, b: null });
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
        const cur = sets[idx].a;
        sets[idx].a = cur == null ? (delta > 0 ? 1 : 0) : Math.max(0, Math.min(20, cur + delta));
      } else {
        const cur = sets[idx].b;
        sets[idx].b = cur == null ? (delta > 0 ? 1 : 0) : Math.max(0, Math.min(20, cur + delta));
      }
      render();
    });
  });

  bindOnce(document.getElementById('btn-confirm-casual-match'), 'click', () =>
    withAction(async () => {
      if (ui.modal?.type !== 'casualMatch') return;
      const playerAId = document.getElementById('casual-player-a')?.value ?? ui.modal.payload.playerAId;
      const playerBId = document.getElementById('casual-player-b')?.value ?? ui.modal.payload.playerBId;
      const playedAt = (document.getElementById('casual-date-input')?.value || ui.modal.payload.playedAt || '').trim();

      if (!playerAId || !playerBId) {
        showToast('Kies een tegenstander.', true);
        return;
      }
      if (playerAId === playerBId) {
        showToast('Kies twee verschillende spelers.', true);
        return;
      }
      if (!parseISODate(playedAt)) {
        showToast('Kies een geldige datum.', true);
        return;
      }

      const rawSets = ui.modal.payload.sets || [];
      const firstSet = rawSets[0];
      if (!firstSet || (firstSet.a == null && firstSet.b == null)) {
        showToast('Vul eerst de score in.', true);
        return;
      }

      const finalSets = rawSets
        .filter((s, idx) => idx === 0 || s.a != null || s.b != null)
        .map((s) => ({ a: s.a ?? 0, b: s.b ?? 0 }))
        .filter((s, idx) => idx === 0 || s.a > 0 || s.b > 0);
      const isEdit = Boolean(ui.modal.payload.id);
      const playersMap = getPlayersMap(ui.state);
      const userId = getCurrentUser(ui)?.id || null;
      const needsConfirm = requiresCasualConfirmation(playersMap, playerAId, playerBId);
      const saved = await store.saveCasualMatch(ui.state, {
        id: ui.modal.payload.id || null,
        playedAt,
        playerAId,
        playerBId,
        sets: finalSets,
        confirmationStatus: needsConfirm ? 'pending' : 'confirmed',
        confirmedBy: needsConfirm ? null : userId,
        createdBy: userId,
      });
      const opponentId = saved.playerAId === userId ? saved.playerBId : saved.playerAId;
      const opponentName = playersMap.get(opponentId)?.shortName || 'je tegenstander';
      ui.modal = null;
      const msg = needsConfirm
        ? isEdit
          ? `Score bijgewerkt — wacht op bevestiging van ${opponentName}.`
          : `Losse enkel opgeslagen — wacht op bevestiging van ${opponentName}.`
        : isEdit
          ? 'Losse enkel bijgewerkt.'
          : 'Losse enkel toegevoegd.';
      if (!isEdit && (ui.activeTab !== 'competitie' || ui.competitieSubTab !== 'enkels')) {
        ui.activeTab = 'competitie';
        ui.competitieSubTab = 'enkels';
        syncRouteHash?.(false);
        showToast(msg);
        render({ scrollTop: true, scrollBehavior: 'instant' });
        return;
      }
      showToast(msg);
      render();
      restoreFocusAfterModal();
    })
  );
}
