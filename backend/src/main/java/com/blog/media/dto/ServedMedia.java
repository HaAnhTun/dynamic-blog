package com.blog.media.dto;

/**
 * What the public image route needs to know about an image before it reads the bytes: the stored type and the SHA-256 of
 * the stored bytes, which is the ETag.
 */
public record ServedMedia(String contentType, String sha256) {}
