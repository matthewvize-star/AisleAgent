package com.aislemate.ocr

import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import com.mrousavy.camera.frameprocessors.Frame
import com.mrousavy.camera.frameprocessors.FrameProcessorPlugin
import com.mrousavy.camera.frameprocessors.FrameProcessorPluginRegistry
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AislemateOcrModule : Module() {
  init {
    OcrRegistration.ensureRegistered()
  }

  override fun definition() = ModuleDefinition {
    Name("AislemateOcr")
  }
}

private object OcrRegistration {
  init {
    FrameProcessorPluginRegistry.addFrameProcessorPlugin("aislemateOcr") { _, _ ->
      AislemateOcrPlugin()
    }
  }

  fun ensureRegistered() = Unit
}

private object OcrRecognizer {
  val client = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
}

private class AislemateOcrPlugin : FrameProcessorPlugin() {
  override fun callback(frame: Frame, arguments: Map<String, Any>?): Map<String, Any> {
    return try {
      val image = InputImage.fromMediaImage(frame.image, frame.imageProxy.imageInfo.rotationDegrees)
      val task = OcrRecognizer.client.process(image)
      // Do not release the retained camera frame on interruption while ML Kit is using it.
      val text = CompletionWait.untilFinished { Tasks.await(task) }.text
      mapOf("status" to "ok", "text" to text)
    } catch (exception: Exception) {
      mapOf("status" to "error")
    }
  }
}
