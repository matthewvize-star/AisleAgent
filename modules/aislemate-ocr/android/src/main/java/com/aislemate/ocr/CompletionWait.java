package com.aislemate.ocr;

import java.util.concurrent.ExecutionException;

final class CompletionWait {
  interface Operation<T> {
    T await() throws InterruptedException, ExecutionException;
  }

  static <T> T untilFinished(Operation<T> operation) throws ExecutionException {
    boolean interrupted = false;
    try {
      while (true) {
        try {
          return operation.await();
        } catch (InterruptedException exception) {
          interrupted = true;
        }
      }
    } finally {
      if (interrupted) Thread.currentThread().interrupt();
    }
  }

  private CompletionWait() {}
}
