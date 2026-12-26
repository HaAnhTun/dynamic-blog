package com.blog.contact.service;

/** Where the copy of a contact message waits, so that the visitor's request never waits for the mail server. */
public interface ContactCopyQueue {

    /**
     * Takes the task to run on another thread.
     *
     * @return false, without running it, when there is no room for it
     */
    boolean offer(Runnable task);
}
