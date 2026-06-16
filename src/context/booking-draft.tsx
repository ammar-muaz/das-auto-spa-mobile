import { createContext, useContext, useState } from 'react';

import { BookingDraft } from '@/types';

interface BookingDraftContextType {
  draft: BookingDraft;
  setDraft: (draft: BookingDraft) => void;
  updateDraft: (partial: Partial<BookingDraft>) => void;
  resetDraft: () => void;
}

const BookingDraftContext = createContext<BookingDraftContextType>({
  draft: {},
  setDraft: () => {},
  updateDraft: () => {},
  resetDraft: () => {},
});

export function BookingDraftProvider({ children }: { children: React.ReactNode }) {
  const [draft, setDraftState] = useState<BookingDraft>({});

  function setDraft(draft: BookingDraft) {
    setDraftState(draft);
  }

  function updateDraft(partial: Partial<BookingDraft>) {
    setDraftState(prev => ({ ...prev, ...partial }));
  }

  function resetDraft() {
    setDraftState({});
  }

  return (
    <BookingDraftContext.Provider value={{ draft, setDraft, updateDraft, resetDraft }}>
      {children}
    </BookingDraftContext.Provider>
  );
}

export function useBookingDraft() {
  return useContext(BookingDraftContext);
}
