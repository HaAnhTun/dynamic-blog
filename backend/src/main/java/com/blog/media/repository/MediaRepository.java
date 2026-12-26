package com.blog.media.repository;

import com.blog.media.entity.Media;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface MediaRepository extends JpaRepository<Media, UUID> {

    /**
     * Total bytes of all stored images, for the quota {@code app.media.max-total-size}. Reads the byte_size column of the
     * metadata table and never touches the bytes table.
     */
    @Query("select coalesce(sum(m.byteSize), 0) from Media m")
    long sumByteSize();

    /**
     * Stored bytes of the images this person uploaded (covers and body images), for the share of an AUTHOR. Reads the metadata
     * table only.
     */
    @Query("select coalesce(sum(m.byteSize), 0) from Media m where m.uploadedBy = :uploader")
    long sumByteSizeUploadedBy(UUID uploader);

    /**
     * Stored bytes of the images uploaded by anyone who is not an ADMIN (and by nobody known, whose rows lost their uploader),
     * for the share that all AUTHORS together may use.
     */
    @Query(value = """
            select coalesce(sum(m.byte_size), 0) from media m
            where m.uploaded_by is null
               or m.uploaded_by not in (select u.id from users u where u.role = 'ADMIN')""", nativeQuery = true)
    long sumByteSizeUploadedByNonAdmins();

    /** The role of an account, as text; empty when there is no such account. For the limits that an ADMIN is exempt from. */
    @Query(value = "select u.role from users u where u.id = :id", nativeQuery = true)
    Optional<String> findRoleOfUser(UUID id);

    /** Images in the body of one post. */
    long countByPostId(UUID postId);

    /**
     * Images in the body of a post, newest first; at the same instant the id decides, so the order does not flip between
     * two reads. Only images whose {@code post_id} is this post: covers and gallery photos are never included (index idx_media_post_id).
     */
    List<Media> findAllByPostIdOrderByCreatedAtDescIdDesc(UUID postId);

    /**
     * A body image of this post that holds exactly these (processed) bytes, by their SHA-256: what an import looks for before it
     * stores an image again (index idx_media_post_id). Covers and gallery photos have no {@code post_id}, so they never match.
     */
    Optional<Media> findFirstByPostIdAndSha256(UUID postId, String sha256);

    /**
     * One of these images (the ones the stored About content already uses) that holds exactly these (processed) bytes: what
     * the site profile import looks for before it stores an image again. Limited to those ids, so an import never shares a
     * row with the avatar, a cover or a gallery photo, whose deletion would then take the About image with it.
     */
    Optional<Media> findFirstByIdInAndSha256(Collection<UUID> ids, String sha256);

    /** An image if and only if it is a body image of exactly this post; empty for covers, gallery photos and images of other posts. */
    Optional<Media> findByIdAndPostId(UUID id, UUID postId);

    /**
     * Whether something that would stay shows one of these images: the text of a post or of an earlier version of one, another
     * post's cover, site content and its earlier versions, a series, a category, a gallery caption or an avatar. A body names an
     * image by its address, not by a foreign key (V25), so this reads the text; only a text that holds {@code /media/} is
     * matched against the ids. It reads every post and revision, so ask once with all the ids. What the undo of an import asks
     * before it deletes images.
     *
     * @param ids a regular expression of the image ids
     * @param deletedPosts the ids, comma separated, of the posts about to be deleted: their text and history do not count
     * @param coverOwners the ids, comma separated, of the posts that lose one of these images as their cover
     */
    @Query(value = """
            select exists (
                select 1 from posts p
                    where not (cast(p.id as text) = any(string_to_array(:deletedPosts, ',')))
                      and ((p.content like '%/media/%' and p.content ~* :ids)
                        or (p.excerpt like '%/media/%' and p.excerpt ~* :ids))
                union all select 1 from posts p
                    where cast(p.cover_media_id as text) ~* :ids
                      and not (cast(p.id as text) = any(string_to_array(:coverOwners, ',')))
                union all select 1 from post_revisions r
                    where not (cast(r.post_id as text) = any(string_to_array(:deletedPosts, ',')))
                      and ((r.content like '%/media/%' and r.content ~* :ids)
                        or (r.excerpt like '%/media/%' and r.excerpt ~* :ids))
                union all select 1 from site_content c
                    where cast(c.data as text) like '%/media/%' and cast(c.data as text) ~* :ids
                union all select 1 from site_content_revision h
                    where cast(h.data as text) like '%/media/%' and cast(h.data as text) ~* :ids
                union all select 1 from series s
                    where (s.description like '%/media/%' and s.description ~* :ids)
                       or (cast(s.translations as text) like '%/media/%' and cast(s.translations as text) ~* :ids)
                union all select 1 from categories g
                    where (g.description like '%/media/%' and g.description ~* :ids)
                       or (cast(g.translations as text) like '%/media/%' and cast(g.translations as text) ~* :ids)
                union all select 1 from gallery_photos f where f.caption like '%/media/%' and f.caption ~* :ids
                union all select 1 from users u
                    where u.avatar_url like '%/media/%' and u.avatar_url ~* :ids)""", nativeQuery = true)
    boolean isShownElsewhere(String ids, String deletedPosts, String coverOwners);
}
