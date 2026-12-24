// Interclub controller (lokaal bewaard voor TPC Bocholt — Heren 35 - 3)
import { formatLocalISO, parseISODate } from '../data/defaultData.js';
import { uid } from '../store.js';

const INTERCLUB_STORAGE_KEY = 'tw_interclub_matches_v1';

export function loadInterclubMatches() {
  try {
    const raw = localStorage.getItem(INTERCLUB_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((m) => m && typeof m === 'object' && typeof m.id === 'string')
      : [];
  } catch {
    return [];
  }
}

export function saveInterclubMatches(list) {
  try {
    localStorage.setItem(INTERCLUB_STORAGE_KEY, JSON.stringify(list || []));
  } catch {
    // negeer opslagfouten in private browsing
  }
}

export function bindInterclubEvents({
  ui,
  bindOnce,
  render,
  showToast,
  openConfirmModal,
  captureFocusDescriptor,
  restoreFocusAfterModal,
}) {
  bindOnce(document.getElementById('btn-add-interclub'), 'click', () => {
    ui.lastModalTriggerSelector = captureFocusDescriptor();
    ui.modal = {
      type: 'interclubMatch',
      payload: {
        id: null,
        date: formatLocalISO(),
        time: '19:00',
        venue: 'home',
        opponent: '',
        location: '',
        score: '',
      },
    };
    render();
    document.getElementById('ic-opponent-input')?.focus();
  });

  document.querySelectorAll('[data-edit-interclub]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      const existing = ui.interclubMatches.find((f) => f.id === btn.dataset.editInterclub);
      if (!existing) return;
      ui.lastModalTriggerSelector = captureFocusDescriptor();
      ui.modal = { type: 'interclubMatch', payload: { ...existing } };
      render();
      document.getElementById('ic-opponent-input')?.focus();
    });
  });

  document.querySelectorAll('[data-delete-interclub]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      const id = btn.dataset.deleteInterclub;
      const existing = ui.interclubMatches.find((f) => f.id === id);
      if (!existing) return;
      openConfirmModal({
        title: 'Ontmoeting verwijderen?',
        message: `Wil je de interclubontmoeting tegen ${existing.opponent || 'deze tegenstander'} verwijderen?`,
        confirmLabel: 'Verwijderen',
        onConfirm: () => {
          ui.interclubMatches = ui.interclubMatches.filter((f) => f.id !== id);
          saveInterclubMatches(ui.interclubMatches);
          ui.modal = null;
          showToast('Ontmoeting verwijderd.');
          render();
        },
      });
    });
  });

  document.querySelectorAll('[data-ic-venue]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      if (ui.modal?.type !== 'interclubMatch') return;
      ui.modal.payload = {
        ...ui.modal.payload,
        opponent: document.getElementById('ic-opponent-input')?.value ?? ui.modal.payload.opponent ?? '',
        date: document.getElementById('ic-date-input')?.value ?? ui.modal.payload.date ?? '',
        time: document.getElementById('ic-time-input')?.value ?? ui.modal.payload.time ?? '19:00',
        location: document.getElementById('ic-location-input')?.value ?? ui.modal.payload.location ?? '',
        score: document.getElementById('ic-score-input')?.value ?? ui.modal.payload.score ?? '',
        venue: btn.dataset.icVenue === 'away' ? 'away' : 'home',
      };
      render();
    });
  });

  bindOnce(document.getElementById('btn-confirm-interclub'), 'click', () => {
    if (ui.modal?.type !== 'interclubMatch') return;
    const opponent = (document.getElementById('ic-opponent-input')?.value || '').trim();
    const date = (document.getElementById('ic-date-input')?.value || '').trim();
    const time = (document.getElementById('ic-time-input')?.value || '').trim();
    const location = (document.getElementById('ic-location-input')?.value || '').trim();
    const score = (document.getElementById('ic-score-input')?.value || '').trim();
    const venue = ui.modal.payload?.venue === 'away' ? 'away' : 'home';

    if (!opponent) {
      showToast('Vul eerst de naam van de tegenstander in.', true);
      return;
    }
    if (!parseISODate(date)) {
      showToast('Kies een geldige datum.', true);
      return;
    }

    const editId = ui.modal.payload?.id;
    if (editId) {
      ui.interclubMatches = ui.interclubMatches.map((f) =>
        f.id === editId ? { ...f, opponent, date, time, location, score, venue } : f
      );
      showToast('Ontmoeting bijgewerkt.');
    } else {
      ui.interclubMatches = [
        ...ui.interclubMatches,
        { id: uid('ic'), opponent, date, time, location, score, venue },
      ];
      showToast('Ontmoeting toegevoegd.');
    }
    saveInterclubMatches(ui.interclubMatches);
    ui.modal = null;
    render();
    restoreFocusAfterModal();
  });
}
