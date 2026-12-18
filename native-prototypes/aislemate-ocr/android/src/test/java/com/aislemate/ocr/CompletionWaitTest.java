package com.aislemate.ocr;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

/** Runnable with javac/java without Android or third-party test dependencies. */
public final class CompletionWaitTest {
  public static void main(String[] args) throws Exception {
    CountDownLatch entered = new CountDownLatch(1);
    CountDownLatch interrupted = new CountDownLatch(1);
    CountDownLatch finish = new CountDownLatch(1);
    AtomicReference<String> result = new AtomicReference<>();
    AtomicReference<Throwable> failure = new AtomicReference<>();
    AtomicBoolean interruptRestored = new AtomicBoolean();
    Thread worker = new Thread(() -> {
      try {
        result.set(CompletionWait.untilFinished(() -> {
          entered.countDown();
          try {
            finish.await();
          } catch (InterruptedException exception) {
            interrupted.countDown();
            throw exception;
          }
          return "done";
        }));
        interruptRestored.set(Thread.currentThread().isInterrupted());
      } catch (Throwable exception) {
        failure.set(exception);
      }
    });
    worker.start();
    try {
      require(entered.await(5, TimeUnit.SECONDS), "worker did not begin");
      worker.interrupt();
      require(interrupted.await(5, TimeUnit.SECONDS), "worker was not interrupted");
      require(worker.isAlive() && result.get() == null, "returned before operation finished");
    } finally {
      finish.countDown();
      worker.join(5000);
    }
    require(!worker.isAlive(), "worker did not finish");
    require(failure.get() == null, "worker failed: " + failure.get());
    require("done".equals(result.get()), "wrong result");
    require(interruptRestored.get(), "interrupt not restored on success");

    AtomicBoolean first = new AtomicBoolean(true);
    try {
      CompletionWait.untilFinished(() -> {
        if (first.getAndSet(false)) throw new InterruptedException();
        throw new ExecutionException(new IllegalStateException("recognizer failed"));
      });
      throw new AssertionError("failure was swallowed");
    } catch (ExecutionException expected) {
      require(Thread.currentThread().isInterrupted(), "interrupt not restored on failure");
    } finally {
      Thread.interrupted();
    }
    System.out.println("CompletionWait tests passed");
  }

  private static void require(boolean value, String message) {
    if (!value) throw new AssertionError(message);
  }
}
