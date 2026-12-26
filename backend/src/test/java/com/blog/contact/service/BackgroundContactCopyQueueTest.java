package com.blog.contact.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;

class BackgroundContactCopyQueueTest {

    @Test
    void holds_a_bounded_line_behind_one_thread_and_refuses_what_does_not_fit() throws Exception {
        BackgroundContactCopyQueue queue = new BackgroundContactCopyQueue(2);
        CountDownLatch started = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        List<String> ran = new CopyOnWriteArrayList<>();
        try {
            assertThat(queue.offer(() -> {
                        started.countDown();
                        await(release);
                        ran.add("running");
                    }))
                    .isTrue();
            assertThat(started.await(5, TimeUnit.SECONDS)).isTrue();
            assertThat(queue.offer(() -> ran.add("first waiting"))).isTrue();
            assertThat(queue.offer(() -> ran.add("second waiting"))).isTrue();

            assertThat(queue.offer(() -> ran.add("too many"))).isFalse();
        } finally {
            release.countDown();
            // Stopping the backend lets what is already in the line finish.
            queue.destroy();
        }

        assertThat(ran).containsExactly("running", "first waiting", "second waiting");
        assertThat(queue.offer(() -> ran.add("after stop"))).isFalse();
    }

    private static void await(CountDownLatch latch) {
        try {
            latch.await();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
