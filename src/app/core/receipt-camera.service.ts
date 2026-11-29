import { Injectable } from '@angular/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';

export interface CapturedReceipt {
  blob: Blob;
  fileName: string;
  previewUrl: string;
}

/** Takes or picks a receipt photo and returns it ready to upload. Null when cancelled. */
@Injectable({ providedIn: 'root' })
export class ReceiptCameraService {
  async capture(source: 'camera' | 'prompt' = 'camera'): Promise<CapturedReceipt | null> {
    try {
      const photo = await Camera.getPhoto({
        quality: 75,
        width: 2000,
        allowEditing: false,
        resultType: CameraResultType.Uri,
        source: source === 'camera' ? CameraSource.Camera : CameraSource.Prompt,
        promptLabelHeader: 'Receipt',
        promptLabelPhoto: 'Choose from library',
        promptLabelPicture: 'Take photo',
      });
      if (!photo.webPath) return null;
      const blob = await (await fetch(photo.webPath)).blob();
      return { blob, fileName: `receipt-${Date.now()}.${photo.format || 'jpg'}`, previewUrl: photo.webPath };
    } catch {
      return null; // cancelled or no permission
    }
  }
}
