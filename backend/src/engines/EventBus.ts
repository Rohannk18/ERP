type EventHandler = (data: any) => Promise<void> | void;

export class EventBus {
  private handlers: Map<string, EventHandler[]> = new Map();

  on(event: string, handler: EventHandler) {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, []);
    }
    this.handlers.get(event)!.push(handler);
  }

  async emit(event: string, data: any) {
    console.log(`[EventBus] Emitting event: ${event}`, data?.orderCode || data?.id || '');
    const listeners = this.handlers.get(event) || [];
    for (const handler of listeners) {
      try {
        await handler(data);
      } catch (err) {
        console.error(`[EventBus] Error in handler for event ${event}:`, err);
      }
    }
  }
}

export const eventBus = new EventBus();
