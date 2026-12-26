package com.blog.postimport.service;

import com.blog.category.repository.CategoryRepository;
import com.blog.common.exception.ApiException;
import com.blog.common.exception.ErrorCode;
import com.blog.common.quota.AuthorQuotaProperties;
import com.blog.common.ratelimit.RateLimiter;
import com.blog.media.repository.MediaRepository;
import com.blog.post.dto.PostLimits;
import com.blog.post.dto.PostUpdateRequest;
import com.blog.post.entity.Post;
import com.blog.post.entity.PostRevision;
import com.blog.post.entity.PostStatus;
import com.blog.post.repository.PostRepository;
import com.blog.post.repository.PostRevisionRepository;
import com.blog.post.service.PostCoverService;
import com.blog.post.service.PostService;
import com.blog.post.service.PostTranslationService;
import com.blog.postimport.dto.PostUndoResponse;
import com.blog.postimport.repository.PostImportRepository;
import com.blog.postimport.repository.PostImportRepository.LogRow;
import com.blog.series.repository.SeriesRepository;
import com.blog.series.service.SeriesService;
import com.blog.tag.entity.Tag;
import com.blog.tag.repository.TagRepository;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * The undo of the post import: the caller's own latest import, when every post it wrote is still as it left it and everything
 * needed to put the earlier state back still exists; otherwise nothing is undone. {@link #undoable} (the status) and
 * {@link #undo} ask the same read-only check, so the page offers exactly what the backend will do.
 *
 * <p>An undo removes the translation links the import made, deletes the drafts it created (with their images, through the
 * post service; for good, also for an author), and puts each updated post back: its text from the revision the import recorded (which keeps the imported
 * text as a newer revision), its category and tags, its place in a series, and it removes a cover the import added. Kept: the
 * categories, tags and series the import created, a series description it filled, and the images it added to the body of a
 * post that existed (the revision of the imported text shows them). An import that replaced a cover cannot be undone: the old
 * image is gone. Nor can one whose images, to be deleted with a draft or an added cover, something else shows by now.
 *
 * <p>No answer and no log line holds text of a post: a refusal is a count.
 */
@Service
@RequiredArgsConstructor
public class PostImportUndoService {

    /** The version of a log item an undo can read; an item written without it (an earlier release) is never undone. */
    static final int LOG_VERSION = 1;

    private static final Logger log = LoggerFactory.getLogger(PostImportUndoService.class);

    private final PostImportRepository importRepository;
    private final PostRepository postRepository;
    private final PostRevisionRepository revisionRepository;
    private final MediaRepository mediaRepository;
    private final CategoryRepository categoryRepository;
    private final TagRepository tagRepository;
    private final SeriesRepository seriesRepository;
    private final PostService postService;
    private final PostCoverService postCoverService;
    private final PostTranslationService translationService;
    private final SeriesService seriesService;
    private final RateLimiter rateLimiter;
    private final AuthorQuotaProperties authorQuota;
    private final ObjectMapper objectMapper;

    /** One written post as the log holds it: identifiers, hashes and flags. */
    private record Item(
            boolean readable,
            boolean created,
            UUID postId,
            String afterHash,
            UUID previousRevisionId,
            UUID previousCategoryId,
            List<UUID> previousTagIds,
            UUID previousSeriesId,
            Integer previousSeriesPosition,
            Integer previousSeriesPart,
            List<UUID> previousSeriesOrder,
            boolean seriesChanged,
            boolean coverAdded,
            boolean coverReplaced,
            List<UUID> linkedPostIds,
            List<UUID> groupPostIds,
            List<UUID> mediaIds) {}

    /** Whether {@link #undo} of this row, the caller's latest, would succeed now. Reads only. */
    boolean undoable(LogRow row, UUID userId, boolean admin) {
        if (row.undone()) {
            return false;
        }
        List<Item> items = items(row);
        return !items.isEmpty() && failing(items, userId, admin) == 0;
    }

    /**
     * Undoes the caller's latest import, all of it or nothing, under the locks of an apply in the same order.
     *
     * @param importId the import the caller means, so that one made since is never undone unseen
     * @throws ApiException 404 {@code POST_IMPORT_NOTHING_TO_UNDO} when the caller has no import or it is undone already;
     *     409 {@code POST_IMPORT_UNDO_CONFLICT} when {@code importId} is not the caller's latest or a post cannot be put
     *     back (a count only); 429 {@code RATE_LIMITED}
     */
    @Transactional
    public PostUndoResponse undo(long importId, UUID userId, boolean admin) {
        rateLimiter.check(RateLimiter.POST_IMPORT_WRITE, userId);
        postRepository.lockTranslationWrites();
        importRepository.lockGlobal();
        LogRow row = importRepository.findLatestOf(userId).orElseThrow(PostImportUndoService::nothingToUndo);
        if (row.id() != importId) {
            throw conflict("This is not your latest import; reload the page");
        }
        if (row.undone()) {
            throw nothingToUndo();
        }
        List<Item> items = items(row);
        if (items.isEmpty()) {
            throw conflict("This import cannot be undone; nothing was changed");
        }
        lock(items);
        int failing = failing(items, userId, admin);
        if (failing > 0) {
            log.info("post import undo refused importId={} failing={}", row.id(), failing);
            throw conflict(failing + (failing == 1 ? " post" : " posts")
                    + " of this import cannot be put back: changed since, something to restore is gone, a cover was"
                    + " replaced or an image is used elsewhere; nothing was undone");
        }
        try {
            putBack(items, userId, admin);
            // Write now, so that a violation is answered here and not found at commit.
            postRepository.flush();
        } catch (DataIntegrityViolationException e) {
            log.warn("post import undo refused importId={} by the database", row.id());
            throw dataChanged();
        } catch (ApiException e) {
            log.warn("post import undo refused importId={} code={}", row.id(), e.getCode());
            throw e.getCode() == ErrorCode.RATE_LIMITED ? e : dataChanged();
        }
        importRepository.markUndone(row.id(), userId);
        int deleted = (int) items.stream().filter(Item::created).count();
        log.info("post import undone importId={} deleted={} restored={}", row.id(), deleted, items.size() - deleted);
        return new PostUndoResponse(row.id(), deleted, items.size() - deleted);
    }

    /** The series of the items, then the translation groups and the posts, each in id order, as an apply takes them. */
    private void lock(List<Item> items) {
        Set<UUID> series = new TreeSet<>();
        Set<UUID> posts = new TreeSet<>();
        for (Item item : items) {
            if (item.previousSeriesId() != null) {
                series.add(item.previousSeriesId());
            }
            posts.add(item.postId());
            posts.addAll(item.linkedPostIds());
        }
        series.forEach(seriesRepository::findByIdForUpdate);
        Set<UUID> groups = new TreeSet<>();
        for (UUID postId : posts) {
            UUID group = postRepository.findTranslationGroupId(postId);
            if (group != null) {
                groups.add(group);
            }
        }
        groups.forEach(postRepository::lockTranslationGroup);
        posts.forEach(postRepository::findByIdForUpdate);
    }

    /** The number of written posts that stand in the way. */
    private int failing(List<Item> items, UUID userId, boolean admin) {
        Set<UUID> linked =
                items.stream().flatMap(item -> item.linkedPostIds().stream()).collect(Collectors.toSet());
        // The posts that leave the series they are in now: their parts are free for the ones that return.
        Set<UUID> leaving = items.stream()
                .filter(item -> item.created() || item.seriesChanged())
                .map(Item::postId)
                .collect(Collectors.toSet());
        Set<Item> broken = items.stream()
                .filter(item -> !intact(item, linked, leaving, userId, admin))
                .collect(Collectors.toSet());
        broken.addAll(showingImagesElsewhere(
                items.stream().filter(item -> !broken.contains(item)).toList(), items));
        return broken.size();
    }

    /**
     * The items whose undo would delete an image that something which stays still shows: the images and the cover of a created
     * draft, or the cover the import added to a post. Deleting it would break that text or page for good.
     *
     * <p>The question reads every post and revision of the site, so it is asked once, with the images of all the items; only when
     * the answer is yes is it asked again for each, to count them. Both ask with the same posts left out (every draft that goes,
     * every post that loses its cover), so the parts agree with the whole: what one draft of the import shows of another goes
     * with it.
     */
    private List<Item> showingImagesElsewhere(List<Item> candidates, List<Item> all) {
        Map<Item, Set<UUID>> images = new LinkedHashMap<>();
        for (Item item : candidates) {
            Set<UUID> doomed = imagesDeletedWith(item);
            if (!doomed.isEmpty()) {
                images.put(item, doomed);
            }
        }
        if (images.isEmpty()) {
            return List.of();
        }
        Set<UUID> deleted = all.stream().filter(Item::created).map(Item::postId).collect(Collectors.toSet());
        Set<UUID> owners = all.stream()
                .filter(item -> item.created() || item.coverAdded())
                .map(Item::postId)
                .collect(Collectors.toSet());
        Predicate<Set<UUID>> shown =
                ids -> mediaRepository.isShownElsewhere(joined(ids, "|"), joined(deleted, ","), joined(owners, ","));
        Set<UUID> allImages = images.values().stream().flatMap(Set::stream).collect(Collectors.toSet());
        if (!shown.test(allImages)) {
            return List.of();
        }
        return images.entrySet().stream()
                .filter(entry -> shown.test(entry.getValue()))
                .map(Map.Entry::getKey)
                .toList();
    }

    /** The images the undo of this item deletes: those of a created draft with its cover, or the cover the import added. */
    private Set<UUID> imagesDeletedWith(Item item) {
        if (!item.created() && !item.coverAdded()) {
            return Set.of();
        }
        Post post = postRepository.findById(item.postId()).orElse(null);
        if (post == null) {
            return Set.of();
        }
        Set<UUID> images = new LinkedHashSet<>();
        if (post.getCover() != null) {
            images.add(post.getCover().getId());
        }
        if (item.created()) {
            mediaRepository
                    .findAllByPostIdOrderByCreatedAtDescIdDesc(post.getId())
                    .forEach(image -> images.add(image.getId()));
        }
        return images;
    }

    private static String joined(Set<UUID> ids, String separator) {
        return ids.stream().map(UUID::toString).collect(Collectors.joining(separator));
    }

    private boolean intact(Item item, Set<UUID> linked, Set<UUID> leaving, UUID userId, boolean admin) {
        if (!item.readable()) {
            return false;
        }
        Post post = postRepository.findById(item.postId()).orElse(null);
        if (post == null
                || !manageable(post, userId, admin)
                || !PostStateHash.of(post).equals(item.afterHash())) {
            return false;
        }
        for (UUID other : item.linkedPostIds()) {
            if (postRepository
                    .findById(other)
                    .filter(found -> manageable(found, userId, admin))
                    .isEmpty()) {
                return false;
            }
        }
        boolean inLink = !item.linkedPostIds().isEmpty() || linked.contains(item.postId());
        if ((item.created() || inLink) && !groupOf(post).equals(new LinkedHashSet<>(item.groupPostIds()))) {
            return false;
        }
        return item.created() ? untouched(post, item) : restorable(post, item, leaving, admin);
    }

    /**
     * A draft nobody has worked on: never published, not put in the featured list, no history, no address of its own, no image
     * the import did not store.
     */
    private boolean untouched(Post post, Item item) {
        return post.getStatus() == PostStatus.DRAFT
                && post.getPublishedAt() == null
                && !post.isFeatured()
                && post.getFeaturedRank() == null
                && !revisionRepository.existsByPostId(post.getId())
                && !postRepository.hasSlugHistory(post.getId())
                && mediaRepository.findAllByPostIdOrderByCreatedAtDescIdDesc(post.getId()).stream()
                        .allMatch(image -> item.mediaIds().contains(image.getId()));
    }

    /** Whether everything an updated post had before the import can be put back. */
    private boolean restorable(Post post, Item item, Set<UUID> leaving, boolean admin) {
        if (item.coverReplaced()) {
            return false;
        }
        // Restoring refuses a revision that is longer than a post may be (one saved before the limits).
        if (item.previousRevisionId() != null
                && revisionRepository
                        .findByIdAndPostId(item.previousRevisionId(), post.getId())
                        .filter(PostImportUndoService::storable)
                        .isEmpty()) {
            return false;
        }
        if (item.previousCategoryId() != null && !categoryRepository.existsById(item.previousCategoryId())) {
            return false;
        }
        if (tagRepository.findAllById(item.previousTagIds()).size()
                != item.previousTagIds().size()) {
            return false;
        }
        // The rule of PostService for an AUTHOR's save, so that the undo never fails on it.
        if (!admin
                && item.previousTagIds().size() > authorQuota.maxTagsPerPost()
                && !post.getTags().stream().map(Tag::getId).toList().containsAll(item.previousTagIds())) {
            return false;
        }
        if (!item.seriesChanged() || item.previousSeriesId() == null) {
            return true;
        }
        // Without the order it had, its place cannot be told: the number alone is renumbered by the import itself.
        if (!item.previousSeriesOrder().contains(item.postId())
                || !seriesRepository.existsById(item.previousSeriesId())) {
            return false;
        }
        return item.previousSeriesPart() == null
                || postRepository
                        .findSeriesPartHolders(item.previousSeriesId(), post.getLanguage(), item.previousSeriesPart())
                        .stream()
                        .allMatch(holder -> holder.equals(post.getId()) || leaving.contains(holder));
    }

    private static boolean storable(PostRevision revision) {
        return revision.getContent().length() <= PostLimits.CONTENT_MAX
                && (revision.getExcerpt() == null || revision.getExcerpt().length() <= PostLimits.EXCERPT_MAX);
    }

    private Set<UUID> groupOf(Post post) {
        if (post.getTranslationGroupId() == null) {
            return Set.of();
        }
        return postRepository.findByTranslationGroupId(post.getTranslationGroupId()).stream()
                .map(Post::getId)
                .collect(Collectors.toSet());
    }

    /** An admin any post; an author their own that they have not deleted. */
    private static boolean manageable(Post post, UUID userId, boolean admin) {
        return admin
                || (post.getDeletedAt() == null
                        && userId.equals(post.getAuthor().getId()));
    }

    /** Links first, then the drafts (which frees their parts), then the updated posts and their places in series. */
    private void putBack(List<Item> items, UUID userId, boolean admin) {
        items.stream()
                .flatMap(item -> item.linkedPostIds().stream())
                .distinct()
                .forEach(postId -> translationService.unlink(postId, userId, admin));
        items.stream().filter(Item::created).forEach(item -> postService.delete(item.postId()));
        List<SeriesService.Place> places = new ArrayList<>();
        for (Item item : items) {
            if (item.created()) {
                continue;
            }
            restore(item, userId);
            if (item.seriesChanged()) {
                places.add(new SeriesService.Place(
                        item.postId(),
                        item.previousSeriesId(),
                        item.previousSeriesOrder(),
                        item.previousSeriesPosition(),
                        item.previousSeriesPart()));
            }
        }
        seriesService.restorePlaces(places);
    }

    /**
     * One updated post: its text from the recorded revision (the post service keeps the imported text as a newer revision),
     * then the category and the tags when they differ (the slug and the language are never sent), then the added cover.
     */
    private void restore(Item item, UUID userId) {
        if (item.previousRevisionId() != null) {
            postService.restoreRevision(item.postId(), item.previousRevisionId(), userId);
        }
        Post post = postRepository
                .findById(item.postId())
                .orElseThrow(() -> new IllegalStateException("a locked post is gone"));
        UUID category = post.getCategory() == null ? null : post.getCategory().getId();
        Set<UUID> tags = post.getTags().stream().map(Tag::getId).collect(Collectors.toSet());
        Set<UUID> before = new LinkedHashSet<>(item.previousTagIds());
        if (!Objects.equals(category, item.previousCategoryId()) || !tags.equals(before)) {
            postService.update(
                    item.postId(),
                    new PostUpdateRequest(
                            post.getTitle(),
                            post.getExcerpt(),
                            post.getContent(),
                            item.previousCategoryId(),
                            before,
                            null,
                            null),
                    userId);
        }
        if (item.coverAdded()) {
            postCoverService.remove(item.postId());
        }
    }

    /** The items of a log row; empty when the stored JSON cannot be read, so that such a row is never undone. */
    private List<Item> items(LogRow row) {
        List<Item> items = new ArrayList<>();
        try {
            for (JsonNode node : objectMapper.readTree(row.items())) {
                items.add(new Item(
                        node.path("undoVersion").asInt(0) == LOG_VERSION,
                        PostImportService.ACTION_CREATED.equals(
                                node.path("action").asString("")),
                        UUID.fromString(node.path("postId").asString("")),
                        node.path("afterHash").asString(""),
                        id(node, "previousRevisionId"),
                        id(node, "previousCategoryId"),
                        ids(node, "previousTagIds"),
                        id(node, "previousSeriesId"),
                        number(node, "previousSeriesPosition"),
                        number(node, "previousSeriesPart"),
                        ids(node, "previousSeriesOrder"),
                        node.path("seriesChanged").asBoolean(false),
                        node.path("coverAdded").asBoolean(false),
                        node.path("coverReplaced").asBoolean(false),
                        ids(node, "linkedPostIds"),
                        ids(node, "groupPostIds"),
                        ids(node, "mediaIds")));
            }
        } catch (JacksonException | IllegalArgumentException e) {
            log.warn("post import log row {} has unreadable items", row.id());
            return List.of();
        }
        return items;
    }

    private static UUID id(JsonNode node, String name) {
        JsonNode value = node.path(name);
        return value.isString() ? UUID.fromString(value.asString()) : null;
    }

    private static Integer number(JsonNode node, String name) {
        JsonNode value = node.path(name);
        return value.isNumber() ? value.asInt() : null;
    }

    private static List<UUID> ids(JsonNode node, String name) {
        List<UUID> ids = new ArrayList<>();
        node.path(name).forEach(value -> ids.add(UUID.fromString(value.asString())));
        return ids;
    }

    private static ApiException nothingToUndo() {
        return new ApiException(
                ErrorCode.POST_IMPORT_NOTHING_TO_UNDO, HttpStatus.NOT_FOUND, "There is no import to undo");
    }

    private static ApiException conflict(String message) {
        return new ApiException(ErrorCode.POST_IMPORT_UNDO_CONFLICT, HttpStatus.CONFLICT, message);
    }

    private static ApiException dataChanged() {
        return conflict("The data changed while undoing; nothing was undone");
    }
}
