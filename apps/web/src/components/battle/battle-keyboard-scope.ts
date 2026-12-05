/** Leave a dismissed action control without drawing another selectable command box. */
export function restoreBattleKeyboardFocus(): void {
  window.requestAnimationFrame(() => {
    document
      .querySelector<HTMLElement>('main[data-battle-keyboard-focus-root="true"]')
      ?.focus({ preventScroll: true })
  })
}

/** Reading controls and native action-details dialogs own keyboard input instead of combat shortcuts. */
export function isBattleShortcutBlocked(target: EventTarget | null, code?: string): boolean {
  // Inspect owns keyboard input even when focus remains on the tile that opened it.
  if (
    document.querySelector(
      '[data-desktop-battle-inspect="true"], [data-pvp-inspect-popup="true"], [data-mobile-battle-popup], [role="dialog"][aria-modal="true"], dialog[open], [data-battle-info-panel], [data-battle-preview-info][open], [data-battle-chronicle-detail-open], [data-battle-terrain-view], [data-battle-mobile-workspace="chat"], [data-battle-mobile-workspace="log"]',
    )
  )
    return true
  if (!(target instanceof HTMLElement)) return false
  return Boolean(
    target.closest(
      'dialog[open][data-battle-action-details], [data-battle-flow], [data-battle-log-reader], [data-battle-inline-log], [data-battle-info-panel]',
    ) ||
    (target.closest('[data-battle-preview-lane]') &&
      !target.closest('[data-battle-facing-choice]')) ||
    (Boolean(target.closest('[data-battle-info-trigger], [data-battle-effect-trigger]')) &&
      (!code || code === 'Space' || code === 'Enter')) ||
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement,
  )
}
