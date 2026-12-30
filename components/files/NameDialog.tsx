'use client';

import { useState } from 'react';
import { limits } from '../../constants/app';
import { Button, Field, Modal } from '../ui';

export function NameDialog({ title, initial, action, busy, onSubmit, onClose }: {
  title: string; initial: string; action: string; busy: boolean; onSubmit: (name: string) => void; onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  return (
    <Modal onClose={onClose} title={title}>
      <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); onSubmit(name); }}>
        <Field autoFocus label="Name" maxLength={limits.itemNameLength} onChange={setName} required value={name} />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} variant="secondary">Cancel</Button>
          <Button disabled={busy || !name.trim() || name === initial} type="submit">{action}</Button>
        </div>
      </form>
    </Modal>
  );
}
