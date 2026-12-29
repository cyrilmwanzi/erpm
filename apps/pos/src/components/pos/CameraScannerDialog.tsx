import { useEffect, useRef, useState } from 'react';
import { Camera, ScanBarcode } from 'lucide-react';
import { Button } from '@scace/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@scace/ui/dialog';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';

interface CameraScannerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBarcodeDetected: (code: string, source: string) => void;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

const SAMPLE_BARCODES = [
  { sku: 'SKU-4012', code: '6901234540121', label: 'Scanner X4' },
  { sku: 'SKU-5590', code: '6901234555903', label: 'RFID Gate' },
  { sku: 'SKU-2218', code: '6901234522189', label: 'Label Roll' },
  { sku: 'SRV-201', code: '6901234502011', label: 'Calibration' },
];

export function CameraScannerDialog({
  open,
  onOpenChange,
  onBarcodeDetected,
}: CameraScannerDialogProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [cameraStatus, setCameraStatus] = useState<'starting' | 'active' | 'unavailable'>('starting');

  useEffect(() => {
    if (!open) return;

    let stream: MediaStream | null = null;
    let rafId = 0;
    let cancelled = false;

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatus('unavailable');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraStatus('active');

        if (window.BarcodeDetector) {
          const detector = new window.BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'code_128', 'upc_a', 'qr_code'],
          });
          const tick = async () => {
            if (cancelled || !videoRef.current) return;
            try {
              const found = await detector.detect(videoRef.current);
              if (found.length > 0 && found[0].rawValue) {
                onBarcodeDetected(found[0].rawValue, 'web-camera');
                onOpenChange(false);
                return;
              }
            } catch {
              // ignore frame read errors
            }
            rafId = requestAnimationFrame(tick);
          };
          rafId = requestAnimationFrame(tick);
        }
      } catch {
        setCameraStatus('unavailable');
      }
    };

    setCameraStatus('starting');
    startCamera();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [open, onBarcodeDetected, onOpenChange]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    onBarcodeDetected(manualCode.trim(), 'manual-barcode');
    setManualCode('');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] p-4 gap-3">
        <DialogHeader className="gap-1">
          <DialogTitle>Barcode Scanner</DialogTitle>
          <DialogDescription>
            Camera viewfinder · USB HID wedge · Manual EAN-13 / SKU entry
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="relative h-48 rounded border border-border bg-primary/5 overflow-hidden flex items-center justify-center">
            {cameraStatus === 'active' ? (
              <video
                ref={videoRef}
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center px-4">
                <Camera className="w-7 h-7 text-muted-foreground mx-auto mb-2" />
                <p className="text-xs font-medium text-foreground">
                  {cameraStatus === 'starting'
                    ? 'Initializing camera stream...'
                    : 'Camera unavailable or permission declined'}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Use a USB HID scanner, type a barcode below, or tap a sample SKU.
                </p>
              </div>
            )}
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-1.5">
            <Label htmlFor="manual-barcode-input">Enter Barcode or SKU</Label>
            <div className="flex gap-2">
              <Input
                id="manual-barcode-input"
                placeholder="e.g. 6901234540121 or SKU-4012"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                className="font-mono-tabular text-xs"
              />
              <Button type="submit">
                <ScanBarcode className="w-4 h-4" />
                <span>Scan</span>
              </Button>
            </div>
          </form>

          <div>
            <p className="text-[11px] font-medium text-muted-foreground mb-1.5">
              Quick Test Barcodes
            </p>
            <div className="grid grid-cols-2 gap-2">
              {SAMPLE_BARCODES.map((sample) => (
                <button
                  key={sample.code}
                  type="button"
                  onClick={() => {
                    onBarcodeDetected(sample.code, 'test-barcode');
                    onOpenChange(false);
                  }}
                  className="text-left px-2.5 py-1.5 rounded border border-border bg-surface-low hover:border-primary transition-colors cursor-pointer"
                >
                  <p className="text-xs font-medium text-foreground">{sample.label}</p>
                  <p className="font-mono-tabular text-[11px] text-muted-foreground">
                    {sample.code}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter className="p-3">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
