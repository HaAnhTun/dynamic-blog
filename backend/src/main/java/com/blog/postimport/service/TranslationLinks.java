package com.blog.postimport.service;

import com.blog.post.entity.Post;
import com.blog.post.entity.PostStatus;
import com.blog.post.repository.PostRepository;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * The {@code translation_of} rules of a post import: for every file that names one, which post it means and whether the two
 * can be linked. The translation service does no per-post ownership check, so this class decides it, the same way for a preview
 * and for an apply, before anything is written. It only reads; the apply makes the links afterwards, through the translation
 * service, in file order, which is the order the files are judged in here.
 *
 * <p>The rules, in order: (1) the target is found by slug among the posts the caller may manage (an admin any post, an author
 * the author's own) and, when none has it, among the other files of the import; no match, unknown or someone else's, is one
 * problem, and nothing about that post is read or reported; (2) a file cannot name its own slug; (3) two posts already in one
 * group need nothing; (4) an author may not touch a group that holds a post of another author; (5) the languages differ; (6)
 * neither grouped makes a group, one grouped takes the other when it has no post in that language, two different groups are
 * not merged. A post the caller's own post is already linked to, and may see, counts as (3) even when it is another author's,
 * so that a downloaded file of such a post imports as unchanged.
 *
 * <p>Problems name other files by position only, never a value.
 */
final class TranslationLinks {

    static final String UNKNOWN = "no post of yours has that slug";
    static final String ITSELF = "a post cannot be a translation of itself";
    static final String FOREIGN_GROUP = "the translations of one of the two posts include a post of another author";
    static final String SAME_LANGUAGE = "both posts are in the same language";
    static final String TWO_GROUPS = "both posts already belong to different sets of translations";
    static final String LANGUAGE_TAKEN = "the other translations already have a post in this language";

    /**
     * A file as these rules see it.
     *
     * @param post the stored post the file updates, null for a new post
     * @param language the language the post has or will have, null when it could not be told
     * @param judged false for a file that has no post of the caller's to speak of (its slug is not available): its link is
     *     not judged, and it is a broken target
     * @param broken whether the file has a problem of its own, apart from its translation link
     */
    record Source(
            int position,
            String slug,
            String translationOf,
            String language,
            Post post,
            boolean judged,
            boolean broken) {}

    /**
     * What the file's link comes to. Either {@code problem} is set, or the target is: an existing post ({@code targetId}) or
     * the file at {@code targetPosition}, which creates it.
     *
     * @param forSelection the problem is caused by which files are ticked, not by the data: it is reported even for a file the
     *     preview accepted
     * @param add whether the apply has a link to make
     */
    record Verdict(String problem, boolean forSelection, UUID targetId, int targetPosition, boolean add) {

        static Verdict refused(String problem) {
            return new Verdict(problem, false, null, 0, false);
        }

        static Verdict selection(String problem) {
            return new Verdict(problem, true, null, 0, false);
        }

        /** What the preview state holds: the target and whether a link is made. Null for a refused link. */
        String fingerprint() {
            return problem != null ? null : (targetId == null ? "new" : targetId.toString()) + (add ? ":add" : ":keep");
        }
    }

    /** A set of translations as it will be: the languages it has and whether a post of another author is in it. */
    private static final class Group {

        private final Set<Object> members = new HashSet<>();
        private final Set<String> languages = new HashSet<>();
        private boolean foreign;

        void add(Object key, String language, boolean foreignMember) {
            members.add(key);
            languages.add(language);
            foreign |= foreignMember;
        }
    }

    private final PostRepository postRepository;
    private final UUID userId;
    private final boolean admin;

    TranslationLinks(PostRepository postRepository, UUID userId, boolean admin) {
        this.postRepository = postRepository;
        this.userId = userId;
        this.admin = admin;
    }

    /**
     * The verdict of every file that names a {@code translation_of}, by position.
     *
     * @param sources the files of the import (for an apply, the ticked ones), in order
     * @param unticked the slugs of the files that are not ticked, to their positions
     */
    Map<Integer, Verdict> judge(List<Source> sources, Map<String, Integer> unticked) {
        Map<String, List<Source>> bySlug = new HashMap<>();
        Set<Integer> broken = new HashSet<>();
        for (Source source : sources) {
            if (source.slug() != null) {
                bySlug.computeIfAbsent(source.slug(), key -> new ArrayList<>()).add(source);
            }
            if (source.broken()) {
                broken.add(source.position());
            }
        }
        // A file whose link is refused is itself a broken target, so judge again until that set stops growing.
        Set<Integer> forSelection = new HashSet<>();
        while (true) {
            Map<Integer, Verdict> verdicts = pass(sources, bySlug, unticked, broken, forSelection);
            boolean grew = false;
            for (Map.Entry<Integer, Verdict> entry : verdicts.entrySet()) {
                if (entry.getValue().problem() != null) {
                    grew |= broken.add(entry.getKey());
                    if (entry.getValue().forSelection()) {
                        grew |= forSelection.add(entry.getKey());
                    }
                }
            }
            if (!grew) {
                return verdicts;
            }
        }
    }

    private Map<Integer, Verdict> pass(
            List<Source> sources,
            Map<String, List<Source>> bySlug,
            Map<String, Integer> unticked,
            Set<Integer> broken,
            Set<Integer> forSelection) {
        Map<Object, Group> groups = new HashMap<>();
        Set<Object> loaded = new HashSet<>();
        Map<Integer, Verdict> verdicts = new LinkedHashMap<>();
        for (Source source : sources) {
            if (source.translationOf() == null || !source.judged() || source.language() == null) {
                continue;
            }
            verdicts.put(source.position(), one(source, bySlug, unticked, broken, forSelection, groups, loaded));
        }
        return verdicts;
    }

    private Verdict one(
            Source source,
            Map<String, List<Source>> bySlug,
            Map<String, Integer> unticked,
            Set<Integer> broken,
            Set<Integer> forSelection,
            Map<Object, Group> groups,
            Set<Object> loaded) {
        String wanted = source.translationOf();
        if (wanted.equals(source.slug())) {
            return Verdict.refused(ITSELF);
        }
        Post own = source.post();
        UUID sibling = visibleSibling(own, wanted);
        if (sibling != null) {
            return new Verdict(null, false, sibling, 0, false);
        }

        Post target = postRepository.findBySlug(wanted).filter(this::manageable).orElse(null);
        Object targetKey;
        String targetLanguage;
        int targetPosition = 0;
        if (target != null) {
            if (own != null && own.getId().equals(target.getId())) {
                return Verdict.refused(ITSELF);
            }
            load(target, groups, loaded);
            targetKey = target.getId();
            targetLanguage = target.getLanguage();
        } else {
            List<Source> files = bySlug.getOrDefault(wanted, List.of()).stream()
                    .filter(file -> file.position() != source.position())
                    .toList();
            if (files.isEmpty()) {
                Integer position = unticked.get(wanted);
                return position == null
                        ? Verdict.refused(UNKNOWN)
                        : Verdict.selection(
                                "the post it translates is in file " + position + ", which is not selected");
            }
            Source file = files.get(0);
            if (files.size() > 1 || broken.contains(file.position())) {
                String problem = "the post it translates is in file " + file.position() + ", which has problems";
                return forSelection.contains(file.position()) ? Verdict.selection(problem) : Verdict.refused(problem);
            }
            targetKey = file.position();
            targetLanguage = file.language();
            targetPosition = file.position();
        }

        Object ownKey = own == null ? source.position() : own.getId();
        if (own != null) {
            load(own, groups, loaded);
        }
        // Against the stored posts, not against the files before this one: two files that name each other both say
        // "link".
        boolean stored = own != null
                && target != null
                && own.getTranslationGroupId() != null
                && own.getTranslationGroupId().equals(target.getTranslationGroupId());
        Verdict linked = new Verdict(null, false, target == null ? null : target.getId(), targetPosition, !stored);
        Group ownGroup = groups.get(ownKey);
        Group targetGroup = groups.get(targetKey);
        if (ownGroup != null && ownGroup == targetGroup) {
            return linked;
        }
        boolean ownForeign = own != null && !own.getAuthor().getId().equals(userId);
        boolean targetForeign = target != null && !target.getAuthor().getId().equals(userId);
        if (!admin && ((ownGroup != null && ownGroup.foreign) || (targetGroup != null && targetGroup.foreign))) {
            return Verdict.refused(FOREIGN_GROUP);
        }
        if (source.language().equals(targetLanguage)) {
            return Verdict.refused(SAME_LANGUAGE);
        }
        if (ownGroup != null && targetGroup != null) {
            return Verdict.refused(TWO_GROUPS);
        }
        if ((ownGroup != null && ownGroup.languages.contains(targetLanguage))
                || (targetGroup != null && targetGroup.languages.contains(source.language()))) {
            return Verdict.refused(LANGUAGE_TAKEN);
        }
        // A file that will not be written takes no place in a group.
        if (!broken.contains(source.position())) {
            Group group = ownGroup != null ? ownGroup : targetGroup != null ? targetGroup : new Group();
            group.add(ownKey, source.language(), ownForeign);
            group.add(targetKey, targetLanguage, targetForeign);
            groups.put(ownKey, group);
            groups.put(targetKey, group);
        }
        return linked;
    }

    /** A post of the same group with that slug that the caller may see: a published one, their own, or any for an admin. */
    private UUID visibleSibling(Post own, String slug) {
        if (own == null || own.getTranslationGroupId() == null) {
            return null;
        }
        return postRepository.findByTranslationGroupId(own.getTranslationGroupId()).stream()
                .filter(member ->
                        !member.getId().equals(own.getId()) && member.getSlug().equals(slug))
                .filter(member -> admin
                        || member.getStatus() == PostStatus.PUBLISHED
                        || member.getAuthor().getId().equals(userId))
                .map(Post::getId)
                .findFirst()
                .orElse(null);
    }

    /** A post its author deleted is hidden from that author (V49). */
    private boolean manageable(Post post) {
        return admin
                || (post.getDeletedAt() == null
                        && userId.equals(post.getAuthor().getId()));
    }

    /** Puts the stored group of a post into the picture, once. */
    private void load(Post post, Map<Object, Group> groups, Set<Object> loaded) {
        UUID id = post.getTranslationGroupId();
        if (id == null || !loaded.add(id)) {
            return;
        }
        Group group = new Group();
        for (Post member : postRepository.findByTranslationGroupId(id)) {
            group.add(
                    member.getId(),
                    member.getLanguage(),
                    !member.getAuthor().getId().equals(userId));
            groups.put(member.getId(), group);
        }
    }
}
