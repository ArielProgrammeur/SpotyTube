
import { baseApi } from '@/core/api/baseApi';

import type {
  ApiMediaCategoriesResponse,
  ApiMediaListResponse,
  ApiMediaResponse,
  MediaCategory,
  MediaItem,
  MediaListArgs,
  MediaListResult,
} from '@/features/media/types/media.types';

export function normalizeMedia(media: ApiMediaResponse): MediaItem {
  return {
    id: media.id,
    serverId: media.server_id,
    serverName: media.server_name,
    externalId: media.external_id,
    type: media.type,
    title: media.title,
    duration: media.duration,
    sizeBytes: media.size_bytes,
    bitrateKbps: media.bitrate_kbps,
    videoCodec: media.video_codec,
    audioCodec: media.audio_codec,
    width: media.width,
    height: media.height,
    container: media.container,
    thumbnailPath: media.thumbnail_path,
    paths: media.paths ?? {},
    isAvailable: media.is_available,
    createdAt: media.created_at,
    updatedAt: media.updated_at,
  };
}

export function normalizeMediaList(
  response: ApiMediaListResponse,
): MediaListResult {
  return {
    items: response.items.map(normalizeMedia),
    total: response.total,
    page: response.page,
    pageSize: response.page_size,
    pages: response.pages,
  };
}

export const mediaApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listMedia: builder.query<MediaListResult, MediaListArgs | void>({
      query: (args) => {
        const {
          page = 1,
          pageSize = 100,
          type,
          serverId,
          query,
          availableOnly = true,
        } = args ?? {};

        return {
          url: 'media',
          params: {
            page,
            page_size: pageSize,
            available_only: availableOnly,
            ...(type ? { type } : {}),
            ...(serverId ? { server_id: serverId } : {}),
            ...(query ? { q: query } : {}),
          },
        };
      },
      transformResponse: (response: ApiMediaListResponse) =>
        normalizeMediaList(response),
      providesTags: ['Media'],
    }),

    getMedia: builder.query<MediaItem, string>({
      query: (mediaId) => `media/${mediaId}`,
      transformResponse: (response: ApiMediaResponse) =>
        normalizeMedia(response),
      providesTags: ['Media'],
    }),

    getMediaCategories: builder.query<MediaCategory[], void>({
      query: () => 'media/categories',
      transformResponse: (response: ApiMediaCategoriesResponse) =>
        response.categories,
      providesTags: ['Media'],
    }),
  }),
  overrideExisting: false,
});

export const {
  useListMediaQuery,
  useGetMediaQuery,
  useGetMediaCategoriesQuery,
} = mediaApi;
