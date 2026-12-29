import { act } from '@testing-library/react';
import type { Socket } from 'socket.io-client';
import { vi } from 'vitest';

type Handler = (...args: never[]) => void;

/** Stands in for a Socket.IO client. `receive` plays an event coming from the server. */
export class FakeSocket {
  connected = false;
  emit = vi.fn();
  emitWithAck = vi.fn();
  timeout = vi.fn(() => ({ emitWithAck: this.emitWithAck }));
  connect = vi.fn();
  disconnect = vi.fn();
  private handlers = new Map<string, Handler[]>();

  on(event: string, handler: Handler) {
    this.handlers.set(event, [...this.handlers.get(event) ?? [], handler]);
    return this;
  }

  off = vi.fn(() => { this.handlers.clear(); });

  async receive(event: string, payload?: unknown) {
    await act(async () => { this.handlers.get(event)?.forEach((handler) => handler(payload as never)); });
  }

  asSocket(): Socket {
    return this as unknown as Socket;
  }
}
