
import { baseApi } from '@/core/api/baseApi';

import type {
  ApiStreamSessionResponse,
  ApiStreamStatusResponse,
  CreateStreamInput,
  StreamSession,
  StreamStatusInfo,
} from '@/features/streams/types/stream.types';

export function normalizeStream(
  session: ApiStreamSessionResponse,
): StreamSession {
  return {
    id: session.id,
    mediaId: session.media_id,
    mediaTitle: session.media_title,
    status: session.status,
    mode: session.mode,
    preferredMode: session.preferred_mode,
    streamUrl: session.stream_url,
    errorMessage: session.error_message,
    startedAt: session.started_at,
    endedAt: session.ended_at,
    createdAt: session.created_at,
    updatedAt: session.updated_at,
  };
}

export function normalizeStreamStatus(
  status: ApiStreamStatusResponse,
): StreamStatusInfo {
  return {
    id: status.id,
    status: status.status,
    mode: status.mode,
    streamUrl: status.stream_url,
    errorMessage: status.error_message,
    startedAt: status.started_at,
    endedAt: status.ended_at,
  };
}

export const streamApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    createStream: builder.mutation<StreamSession, CreateStreamInput>({
      query: (input) => ({
        url: 'streams',
        method: 'POST',
        body: {
          media_id: input.mediaId,
          preferred_mode: input.preferredMode ?? 'auto',
        },
      }),
      transformResponse: (response: ApiStreamSessionResponse) =>
        normalizeStream(response),
      invalidatesTags: ['Stream'],
    }),

    getStream: builder.query<StreamSession, string>({
      query: (streamId) => `streams/${streamId}`,
      transformResponse: (response: ApiStreamSessionResponse) =>
        normalizeStream(response),
      providesTags: ['Stream'],
    }),

    getStreamStatus: builder.query<StreamStatusInfo, string>({
      query: (streamId) => `streams/${streamId}/status`,
      transformResponse: (response: ApiStreamStatusResponse) =>
        normalizeStreamStatus(response),
      providesTags: ['Stream'],
    }),

    stopStream: builder.mutation<StreamSession, string>({
      query: (streamId) => ({
        url: `streams/${streamId}`,
        method: 'DELETE',
      }),
      transformResponse: (response: ApiStreamSessionResponse) =>
        normalizeStream(response),
      invalidatesTags: ['Stream'],
    }),
  }),
  overrideExisting: false,
});

export const {
  useCreateStreamMutation,
  useGetStreamQuery,
  useGetStreamStatusQuery,
  useStopStreamMutation,
} = streamApi;
