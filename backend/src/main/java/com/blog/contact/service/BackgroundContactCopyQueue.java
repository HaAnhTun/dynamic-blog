package com.blog.contact.service;

import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * One thread of its own and a bounded line in front of it. One thread is enough for a site ceiling of 60 messages an hour,
 * and the bound means a mail server that hangs cannot pile up work. The message itself is already stored, so a copy that
 * does not fit, or is still waiting when the backend stops, is only logged: the inbox is the record.
 *
 * <p>The executor is private on purpose: an {@code Executor} bean would make Spring Boot drop its own task executor.
 */
@Component
public class BackgroundContactCopyQueue implements ContactCopyQueue, DisposableBean {

    private static final Logger log = LoggerFactory.getLogger(BackgroundContactCopyQueue.class);

    static final int CAPACITY = 100;
    /** As long as one SMTP step may take (the mail timeouts in application.yml). */
    private static final long SHUTDOWN_WAIT_SECONDS = 10;

    private final ThreadPoolExecutor worker;

    @Autowired
    public BackgroundContactCopyQueue() {
        this(CAPACITY);
    }

    BackgroundContactCopyQueue(int capacity) {
        this.worker = new ThreadPoolExecutor(
                1,
                1,
                30,
                TimeUnit.SECONDS,
                new ArrayBlockingQueue<>(capacity),
                Thread.ofPlatform().name("contact-copy").daemon(true).factory());
        worker.allowCoreThreadTimeOut(true);
    }

    @Override
    public boolean offer(Runnable task) {
        try {
            worker.execute(task);
            return true;
        } catch (RejectedExecutionException e) {
            return false;
        }
    }

    @Override
    public void destroy() throws InterruptedException {
        worker.shutdown();
        if (!worker.awaitTermination(SHUTDOWN_WAIT_SECONDS, TimeUnit.SECONDS)) {
            List<Runnable> waiting = worker.shutdownNow();
            log.warn("contact mail copies not sent at shutdown: {}", waiting.size() + 1);
        }
    }
}
