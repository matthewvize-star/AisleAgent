import { requireNativeModule } from 'expo';
import { Platform } from 'react-native';
import { runAsync, VisionCameraProxy, type Frame } from 'react-native-vision-camera';
import { classifyOcrResult, type OcrFrameResult } from './ocrResult';

/** onResult must be a worklet-safe callback, e.g. Worklets.createRunOnJS(...). */
export function createOcrFrameProcessor(onResult: (result: OcrFrameResult) => void): (frame: Frame) => void {
  if (Platform.OS !== 'android') throw new Error('AisleMate OCR is only available on Android');
  requireNativeModule('AislemateOcr');
  const plugin = VisionCameraProxy.initFrameProcessorPlugin('aislemateOcr', {});
  if (!plugin) throw new Error('Android OCR frame processor is not installed or registered');
  return (frame: Frame) => {
    'worklet';
    runAsync(frame, () => {
      'worklet';
      let result: OcrFrameResult;
      try {
        result = classifyOcrResult(plugin.call(frame, {}));
      } catch {
        result = { kind: 'error' };
      }
      onResult(result);
    });
  };
}
