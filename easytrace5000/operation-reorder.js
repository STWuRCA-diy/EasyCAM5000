/*!
 * @file        easytrace5000/operation-reorder.js
 * @description Operation tiles dragged into the order they are machined in, inside their own group
 * @author      STWuRCA-diy (added in this modified version, not part of the original EasyCAM5000)
 * @copyright   2026 STWuRCA-diy; builds on EasyCAM5000, 2025-2026 Eltryus - Ricardo Marques
 * @see         {@link https://github.com/RicardoJCMarques/EasyCAM5000}
 *
 * SPDX-FileCopyrightText: 2026 STWuRCA-diy
 * SPDX-FileCopyrightText: 2025-2026 Eltryus - Ricardo Marques
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

(function() {
  'use strict';

  const DRAG_THRESHOLD = 5; // px before a press on a tile becomes a drag
  const SLIDE_MS = 150;

  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  /**
   * Pointer events, not HTML5 drag and drop: the page's own drop handlers take files, and touch
   * screens fire no dragstart. A tile never leaves its .category-files list, so an operation
   * cannot change type. While a drag runs only the neighbours move in the DOM.
   */
  class OperationReorder {
    /**
     * @param {HTMLElement} tree
     * @param {(type: string, operationIds: string[], movedId: string) => void} onReorder
     */
    constructor(tree, onReorder) {
      this.onReorder = onReorder;
      this.drag = null;
      this.onMove = e => this.move(e);
      this.onUp = e => { if (e.pointerId === this.drag?.pointerId) this.finish(true); };
      this.onCancel = e => { if (e.pointerId === this.drag?.pointerId) this.finish(false); };
      this.onKey = e => {
        if (e.key !== 'Escape' || !this.drag?.active) return;
        e.preventDefault();
        e.stopPropagation();
        this.finish(false);
      };
      tree.addEventListener('pointerdown', e => this.press(e));
      // Capture: the tree's own arrow keys move the focus.
      tree.addEventListener('keydown', e => this.keyMove(e), true);
    }

    static tilesOf(list) {
      return [...list.children].filter(el => el.classList.contains('file-node'));
    }

    press(e) {
      if (e.button !== 0 || this.drag) return;
      const row = e.target.closest('.file-node-content');
      if (!row || e.target.closest('button')) return;
      // A finger on the row scrolls the list; on the handle it drags.
      if (e.pointerType === 'touch' && !e.target.closest('.file-drag-handle')) return;
      const tile = row.closest('.file-node');
      const list = tile.parentElement;
      const order = OperationReorder.tilesOf(list);
      if (order.length < 2) return;
      this.drag = {
        tile, list, order,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        grab: e.clientY - tile.getBoundingClientRect().top,
        active: false
      };
      window.addEventListener('pointermove', this.onMove);
      window.addEventListener('pointerup', this.onUp);
      window.addEventListener('pointercancel', this.onCancel);
      window.addEventListener('keydown', this.onKey, true);
    }

    move(e) {
      const drag = this.drag;
      if (e.pointerId !== drag.pointerId) return;
      if (!drag.active) {
        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < DRAG_THRESHOLD) return;
        drag.active = true;
        // Tiles fold to their title row, so a swap is one row of travel.
        drag.list.classList.add('is-reordering');
        drag.tile.classList.add('is-dragged');
        document.documentElement.classList.add('is-dragging-operation');
      }
      e.preventDefault();
      const { tile, list } = drag;
      const height = tile.offsetHeight;
      const top = e.clientY - drag.grab - list.getBoundingClientRect().top - list.clientTop;
      const y = Math.max(0, Math.min(list.clientHeight - height, top));
      const center = y + height / 2;
      const middle = el => el.offsetTop + el.offsetHeight / 2;
      for (let prev; (prev = tile.previousElementSibling) && center < middle(prev);) {
        this.slide(prev, () => tile.after(prev));
      }
      for (let next; (next = tile.nextElementSibling) && center > middle(next);) {
        this.slide(next, () => tile.before(next));
      }
      tile.style.transform = `translateY(${y - tile.offsetTop}px)`;
    }

    /** Moves a tile in the DOM and lets it glide from where it was. */
    slide(tile, place) {
      const before = tile.offsetTop;
      place();
      if (reducedMotion()) return;
      tile.animate([{ transform: `translateY(${before - tile.offsetTop}px)` }, { transform: 'none' }], { duration: SLIDE_MS, easing: 'ease-out' });
    }

    finish(commit) {
      const { tile, list, order, active } = this.drag;
      this.drag = null;
      window.removeEventListener('pointermove', this.onMove);
      window.removeEventListener('pointerup', this.onUp);
      window.removeEventListener('pointercancel', this.onCancel);
      window.removeEventListener('keydown', this.onKey, true);
      if (!active) return;
      tile.style.transform = '';
      tile.classList.remove('is-dragged');
      list.classList.remove('is-reordering');
      document.documentElement.classList.remove('is-dragging-operation');
      // The release also clicks the row, which would select it.
      const swallow = e => { e.preventDefault(); e.stopPropagation(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, true), 0);
      if (!commit) list.append(...order);
      else this.report(tile, order);
    }

    /** Alt+Up and Alt+Down move the focused tile. */
    keyMove(e) {
      if (!e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      const row = e.target.closest('.file-node-content');
      if (!row) return;
      e.preventDefault();
      e.stopPropagation();
      if (this.drag) return;
      const tile = row.closest('.file-node');
      const order = OperationReorder.tilesOf(tile.parentElement);
      const neighbour = e.key === 'ArrowUp' ? tile.previousElementSibling : tile.nextElementSibling;
      if (!neighbour) return;
      // The neighbour moves, so the focused row keeps its focus.
      if (e.key === 'ArrowUp') tile.after(neighbour);
      else tile.before(neighbour);
      tile.scrollIntoView({ block: 'nearest' });
      this.report(tile, order);
    }

    report(tile, before) {
      const list = tile.parentElement;
      const now = OperationReorder.tilesOf(list);
      if (now.every((el, i) => el === before[i])) return;
      this.onReorder(
        list.closest('.operation-category').dataset.opType,
        now.map(el => el.dataset.operationId),
        tile.dataset.operationId
      );
    }
  }

  window.OperationReorder = OperationReorder;
})();
