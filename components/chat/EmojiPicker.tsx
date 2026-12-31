'use client';

import { useState } from 'react';
import { emojiGroups } from '../../constants/emojis';
import { inputClass } from '../ui';
import { findEmojis } from './functions';
import { useDismiss } from './useDismiss';

/** Stays open while choosing, so several emojis can be added. A click outside or Escape closes it. */
export function EmojiPicker({ onPick, onClose }: { onPick: (emoji: string) => void; onClose: () => void }) {
  const [search, setSearch] = useState('');
  const [groupName, setGroupName] = useState(emojiGroups[0].name);
  // The button that opens the picker also closes it.
  const panel = useDismiss<HTMLDivElement>(onClose, '[data-emoji-button]');

  const emojis = findEmojis(search, groupName);
  return (
    <div aria-label="Emojis" className="absolute bottom-full left-3 z-10 mb-2 flex h-80 w-80 max-w-[calc(100%-1.5rem)] flex-col rounded-2xl border border-slate-200 bg-white shadow-xl" ref={panel} role="dialog">
      <div className="p-3 pb-2">
        <input aria-label="Search emojis" className={inputClass} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} placeholder="Search emojis" type="search" value={search} />
      </div>
      {!search.trim() && (
        <div className="flex border-b border-slate-200 px-2" role="tablist">
          {emojiGroups.map(({ name, emojis: [first] }) => (
            <button aria-label={name} aria-selected={name === groupName} className={`flex-1 border-b-2 py-1.5 text-lg ${name === groupName ? 'border-indigo-600' : 'border-transparent opacity-60 hover:opacity-100'}`} key={name} onClick={() => setGroupName(name)} role="tab" title={name} type="button">{first.symbol}</button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto p-2" key={groupName}>
        {emojis.length === 0 && <p className="p-4 text-center text-sm text-slate-500">No emojis found.</p>}
        <div className="grid grid-cols-8">
          {emojis.map(({ symbol, words }) => (
            <button aria-label={`${symbol} ${words}`} className="grid aspect-square place-items-center rounded-lg text-2xl hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600" key={symbol} onClick={() => onPick(symbol)} title={words} type="button">{symbol}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
