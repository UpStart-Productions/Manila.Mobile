import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Camera, CameraPermissionState, CameraResultType, CameraSource } from '@capacitor/camera';

export interface CapturedReceipt {
  blob: Blob;
  fileName: string;
  previewUrl: string;
}

export type ReceiptCaptureSource = 'camera' | 'photos' | 'prompt';

/** User-facing failure (not a cancel). */
export class ReceiptCaptureError extends Error {
  constructor(
    message: string,
    readonly kind: 'permission' | 'unavailable' = 'unavailable',
  ) {
    super(message);
  }
}

/** Take or pick a receipt/product photo, ready to upload. Null when the user cancels. */
@Injectable({ providedIn: 'root' })
export class ReceiptCameraService {
  async capture(source: ReceiptCaptureSource = 'prompt'): Promise<CapturedReceipt | null> {
    if (!Capacitor.isPluginAvailable('Camera')) {
      throw new ReceiptCaptureError('Camera is not available on this device.', 'unavailable');
    }

    await this.ensurePermissions(source);

    try {
      const photo = await Camera.getPhoto({
        quality: 75,
        width: 2000,
        allowEditing: false,
        resultType: CameraResultType.Uri,
        source: this.mapSource(source),
        promptLabelHeader: 'Expense photo',
        promptLabelPhoto: 'Choose from library',
        promptLabelPicture: 'Take photo',
      });
      if (!photo.webPath) return null;

      const previewUrl = Capacitor.isNativePlatform() ? Capacitor.convertFileSrc(photo.webPath) : photo.webPath;
      const blob = await this.uriToBlob(previewUrl, photo.format || 'jpeg');
      const ext = photo.format === 'png' ? 'png' : 'jpg';
      return { blob, fileName: `receipt-${Date.now()}.${ext}`, previewUrl };
    } catch (err) {
      if (this.isUserCancel(err)) return null;
      throw new ReceiptCaptureError(
        err instanceof Error ? err.message : 'The photo did not load. Try again.',
        'unavailable',
      );
    }
  }

  private mapSource(source: ReceiptCaptureSource): CameraSource {
    if (source === 'camera') return CameraSource.Camera;
    if (source === 'photos') return CameraSource.Photos;
    return CameraSource.Prompt;
  }

  private async ensurePermissions(source: ReceiptCaptureSource): Promise<void> {
    // Android picks library photos through the system photo picker, which needs no permission
    // (Play policy forbids READ_MEDIA_IMAGES for occasional use like receipts). Only iOS asks for photos access.
    const photosNeedPermission = Capacitor.getPlatform() !== 'android';
    const wantsCamera = source === 'camera' || source === 'prompt';
    const wantsPhotos = photosNeedPermission && (source === 'photos' || source === 'prompt');
    const need: Array<'camera' | 'photos'> = [];
    if (wantsCamera) need.push('camera');
    if (wantsPhotos) need.push('photos');

    let current = await Camera.checkPermissions();
    if (this.denied(need, current)) {
      current = await Camera.requestPermissions({ permissions: need });
    }

    if (wantsCamera && current.camera === 'denied' && !wantsPhotos && (photosNeedPermission || source === 'camera')) {
      throw new ReceiptCaptureError('Allow camera access in Settings to take a photo.', 'permission');
    }
    if (wantsPhotos && current.photos === 'denied' && !wantsCamera) {
      throw new ReceiptCaptureError('Allow photo library access in Settings to choose a photo.', 'permission');
    }
    if (source === 'camera' && current.camera !== 'granted') {
      throw new ReceiptCaptureError('Allow camera access in Settings to take a photo.', 'permission');
    }
    if (photosNeedPermission && source === 'prompt' && current.camera === 'denied' && current.photos === 'denied') {
      throw new ReceiptCaptureError('Allow camera or photo access in Settings to add a photo.', 'permission');
    }
  }

  private denied(need: Array<'camera' | 'photos'>, status: Awaited<ReturnType<typeof Camera.checkPermissions>>): boolean {
    return need.some((p) => {
      const state = status[p] as CameraPermissionState;
      return state !== 'granted' && state !== 'limited';
    });
  }

  private async uriToBlob(uri: string, format: string): Promise<Blob> {
    const response = await fetch(uri);
    if (!response.ok) {
      throw new ReceiptCaptureError('The photo did not load. Try again.', 'unavailable');
    }
    const blob = await response.blob();
    if (blob.size === 0) {
      throw new ReceiptCaptureError('The photo did not load. Try again.', 'unavailable');
    }
    if (!blob.type) {
      return new Blob([blob], { type: format === 'png' ? 'image/png' : 'image/jpeg' });
    }
    return blob;
  }

  private isUserCancel(err: unknown): boolean {
    const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    return msg.includes('cancel') || msg.includes('dismiss') || msg.includes('no image');
  }
}