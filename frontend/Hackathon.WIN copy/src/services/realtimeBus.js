/**
 * Reactive Real-Time Event Bus for RetailPulse.
 *
 * - Broadcasts store mutations immediately in-tab so Overview, Sales,
 *   Customers, Demand, and Automation views update without full-page refresh.
 * - Uses BroadcastChannel across open browser tabs when supported.
 * - Provides connectLiveEventStream() for future Live Mode SSE / WebSocket sync
 *   with reliable periodic polling fallback.
 */

const listeners = new Set();
let broadcastChannel = null;

function getChannel() {
  if (broadcastChannel) return broadcastChannel;
  try {
    if (typeof window !== 'undefined' && typeof window.BroadcastChannel === 'function') {
      broadcastChannel = new window.BroadcastChannel('retailpulse-realtime-v1');
      broadcastChannel.onmessage = (msg) => {
        if (msg?.data && typeof msg.data === 'object') {
          notifyLocalListeners({ ...msg.data, fromBroadcast: true });
        }
      };
    }
  } catch {
    // Ignore environments without BroadcastChannel
  }
  return broadcastChannel;
}

function notifyLocalListeners(event) {
  for (const fn of listeners) {
    try {
      fn(event);
    } catch {
      // Isolate listener errors
    }
  }
}

export function subscribeRealtimeUpdates(listener) {
  if (typeof listener !== 'function') return () => {};
  getChannel();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function publishRealtimeUpdate(payload = {}) {
  const event = {
    type: payload.type || 'ledger.updated',
    reason: payload.reason || 'mutation',
    timestamp: new Date().toISOString(),
    ...payload,
  };

  notifyLocalListeners(event);

  const channel = getChannel();
  if (channel) {
    try {
      channel.postMessage(event);
    } catch {
      // Ignore closed channel
    }
  }
  return event;
}

/**
 * Connects to a backend Server-Sent Events (SSE) stream when Live Mode is active
 * and falls back cleanly to periodic polling when SSE is unavailable.
 */
export function connectLiveEventStream({
  streamUrl,
  onEvent,
  onStatusChange,
  pollIntervalMs = 30000,
  onPollFallback,
} = {}) {
  let eventSource = null;
  let pollTimer = null;
  let closed = false;

  const startPollingFallback = () => {
    if (closed || pollTimer) return;
    onStatusChange?.('polling');
    if (typeof window === 'undefined') return;
    pollTimer = window.setInterval(() => {
      if (!closed) onPollFallback?.();
    }, pollIntervalMs);
  };

  if (typeof window !== 'undefined' && streamUrl && typeof window.EventSource === 'function') {
    try {
      eventSource = new window.EventSource(streamUrl);
      eventSource.onopen = () => {
        onStatusChange?.('sse_connected');
      };
      eventSource.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data);
          onEvent?.(parsed);
        } catch {
          onEvent?.({ type: 'ledger.updated', raw: msg.data });
        }
      };
      eventSource.onerror = () => {
        eventSource?.close();
        eventSource = null;
        startPollingFallback();
      };
    } catch {
      startPollingFallback();
    }
  } else {
    startPollingFallback();
  }

  return () => {
    closed = true;
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (pollTimer && typeof window !== 'undefined') {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  };
}
