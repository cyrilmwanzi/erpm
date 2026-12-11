import { useEffect, useRef } from 'react';
import { isTauriRuntime } from '@/src/lib/utils';
import type { BarcodeScanEvent } from '@/src/types/pos';

export function useBarcodeScanner(
  enabled: boolean,
  onScan: (code: string, source: string) => void,
) {
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return;

    let unlistenTauri: (() => void) | undefined;
    if (isTauriRuntime()) {
      import('@tauri-apps/api/event')
        .then(({ listen }) =>
          listen<BarcodeScanEvent>('barcode-scanned', (event) => {
            if (event.payload?.code) {
              onScanRef.current(event.payload.code, event.payload.source || 'rust-hardware');
            }
          }),
        )
        .then((unsub) => {
          unlistenTauri = unsub;
        })
        .catch(() => {});
    }

    let buffer = '';
    let lastKeyTime = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (isInputFocused) return;

      const now = Date.now();
      if (now - lastKeyTime > 80) {
        buffer = '';
      }
      lastKeyTime = now;

      if (e.key === 'Enter') {
        if (buffer.length >= 4) {
          e.preventDefault();
          const scanned = buffer;
          buffer = '';
          onScanRef.current(scanned, 'hid-keyboard-wedge');
        } else {
          buffer = '';
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        buffer += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (unlistenTauri) unlistenTauri();
    };
  }, [enabled]);
}
