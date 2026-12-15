import { useState } from 'react';

/**
 * The rows ticked in a paged recipient table. The table reports only ids, but the send dialog needs
 * the rows themselves (name, number, preview values), and a row ticked on page 1 is no longer in
 * the list once the user moves to page 2 — so rows are kept here as they are ticked.
 */
export function useRecipientSelection<T>(getId: (row: T) => number) {
  const [selected, setSelected] = useState<Map<number, T>>(new Map());

  function change(ids: number[], pageRows: T[]) {
    const next = new Map<number, T>();
    for (const id of ids) {
      const row = pageRows.find((candidate) => getId(candidate) === id) ?? selected.get(id);
      if (row) next.set(id, row);
    }
    setSelected(next);
  }

  function clear() {
    setSelected(new Map());
  }

  return { selectedIds: [...selected.keys()], selectedRows: [...selected.values()], change, clear };
}

export type RecipientSelection<T> = ReturnType<typeof useRecipientSelection<T>>;
