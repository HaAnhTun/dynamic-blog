package com.blog.postimport.dto;

/**
 * What an undo put back.
 *
 * @param importId the import that was undone
 * @param deleted the drafts it had created, now deleted
 * @param restored the posts it had updated, now as they were before it
 */
public record PostUndoResponse(long importId, int deleted, int restored) {}
