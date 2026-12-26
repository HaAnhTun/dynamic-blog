package com.blog.postimport.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.blog.category.repository.CategoryRepository;
import com.blog.common.exception.ApiException;
import com.blog.common.quota.AuthorQuotaProperties;
import com.blog.common.ratelimit.RateLimiter;
import com.blog.media.entity.Media;
import com.blog.media.repository.MediaRepository;
import com.blog.post.entity.Post;
import com.blog.post.entity.PostStatus;
import com.blog.post.repository.PostRepository;
import com.blog.post.repository.PostRevisionRepository;
import com.blog.post.service.PostCoverService;
import com.blog.post.service.PostService;
import com.blog.post.service.PostTranslationService;
import com.blog.postimport.repository.PostImportRepository;
import com.blog.postimport.repository.PostImportRepository.LogRow;
import com.blog.series.repository.SeriesRepository;
import com.blog.series.service.SeriesService;
import com.blog.tag.repository.TagRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.util.unit.DataSize;
import tools.jackson.databind.json.JsonMapper;

/**
 * How often the undo asks whether an image is shown elsewhere. That statement reads every post and revision of the site, so an
 * import of many files asks it once, with all their images, and asks per file only to count the files when the answer is yes.
 * The status runs it on every load of the import page and the undo runs it under its locks.
 */
class PostImportUndoServiceTest {

    private static final int FILES = 3;

    private final UUID person = UUID.randomUUID();
    private final PostRepository postRepository = mock(PostRepository.class);
    private final MediaRepository mediaRepository = mock(MediaRepository.class);
    private final PostImportRepository importRepository = mock(PostImportRepository.class);

    private final List<UUID> posts = new ArrayList<>();
    private final List<UUID> images = new ArrayList<>();
    private PostImportUndoService service;
    private LogRow row;

    @BeforeEach
    void setUp() {
        service = new PostImportUndoService(
                importRepository,
                postRepository,
                mock(PostRevisionRepository.class),
                mediaRepository,
                mock(CategoryRepository.class),
                mock(TagRepository.class),
                mock(SeriesRepository.class),
                mock(PostService.class),
                mock(PostCoverService.class),
                mock(PostTranslationService.class),
                mock(SeriesService.class),
                mock(RateLimiter.class),
                new AuthorQuotaProperties(10, 30, 30, 1000, 100, DataSize.ofMegabytes(100), 50, 5),
                JsonMapper.builder().build());
        List<String> items = new ArrayList<>();
        for (int i = 0; i < FILES; i++) {
            items.add(createdDraft());
        }
        row = new LogRow(1, Instant.now(), FILES, "[" + String.join(",", items) + "]", null);
        when(importRepository.findLatestOf(person)).thenReturn(Optional.of(row));
    }

    /** A draft with one image, still as the import left it, and its log item. */
    private String createdDraft() {
        UUID postId = UUID.randomUUID();
        UUID imageId = UUID.randomUUID();
        Post post = mock(Post.class);
        when(post.getId()).thenReturn(postId);
        when(post.getStatus()).thenReturn(PostStatus.DRAFT);
        when(post.getFeaturedRank()).thenReturn(null);
        Media image = mock(Media.class);
        when(image.getId()).thenReturn(imageId);
        when(postRepository.findById(postId)).thenReturn(Optional.of(post));
        when(mediaRepository.findAllByPostIdOrderByCreatedAtDescIdDesc(postId)).thenReturn(List.of(image));
        posts.add(postId);
        images.add(imageId);
        return "{\"action\":\"created\",\"undoVersion\":1,\"postId\":\"" + postId + "\",\"afterHash\":\""
                + PostStateHash.of(post) + "\",\"mediaIds\":[\"" + imageId + "\"]}";
    }

    @Test
    void an_import_of_several_files_whose_images_nothing_else_shows_is_asked_about_once() {
        assertThat(service.undoable(row, person, true)).isTrue();

        ArgumentCaptor<String> asked = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> deleted = ArgumentCaptor.forClass(String.class);
        verify(mediaRepository, times(1)).isShownElsewhere(asked.capture(), deleted.capture(), anyString());
        assertThat(asked.getValue().split("\\|")).containsExactlyInAnyOrderElementsOf(text(images));
        // Every draft of the import goes, so what one of them shows of another is shown by nothing that stays.
        assertThat(deleted.getValue().split(",")).containsExactlyInAnyOrderElementsOf(text(posts));
    }

    @Test
    void when_something_shows_one_of_them_each_file_is_asked_for_the_count_with_the_same_exclusions() {
        ArgumentCaptor<String> asked = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> deleted = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> owners = ArgumentCaptor.forClass(String.class);
        when(mediaRepository.isShownElsewhere(anyString(), anyString(), anyString()))
                .thenAnswer(call ->
                        call.<String>getArgument(0).contains(images.get(1).toString()));

        assertThatThrownBy(() -> service.undo(1, person, true))
                .isInstanceOf(ApiException.class)
                .hasMessageStartingWith("1 post ");

        verify(mediaRepository, times(1 + FILES))
                .isShownElsewhere(asked.capture(), deleted.capture(), owners.capture());
        assertThat(deleted.getAllValues()).containsOnly(deleted.getAllValues().get(0));
        assertThat(owners.getAllValues()).containsOnly(owners.getAllValues().get(0));
    }

    private static List<String> text(List<UUID> ids) {
        return ids.stream().map(UUID::toString).toList();
    }
}
