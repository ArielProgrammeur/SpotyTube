
export type StreamMode =
  | 'auto'
  | 'http'
  | 'hls'
  | 'hls_vod'
  | 'rtsp'
  | 'webrtc';

export type SelectedStreamMode = Exclude<StreamMode, 'auto'>;

export type StreamStatus =
  | 'created'
  | 'starting'
  | 'active'
  | 'failed'
  | 'stopped';


export interface ApiStreamSessionResponse {
  id: string;
  media_id: string;
  media_title: string | null;
  status: StreamStatus;
  mode: SelectedStreamMode | null;
  preferred_mode: StreamMode;
  stream_url: string | null;
  error_message: string | null;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StreamSession {
  id: string;
  mediaId: string;
  mediaTitle: string | null;
  status: StreamStatus;
  mode: SelectedStreamMode | null;
  preferredMode: StreamMode;
  streamUrl: string | null;
  errorMessage: string | null;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiStreamStatusResponse {
  id: string;
  status: StreamStatus;
  mode: SelectedStreamMode | null;
  stream_url: string | null;
  error_message: string | null;
  started_at: string | null;
  ended_at: string | null;
}

export interface StreamStatusInfo {
  id: string;
  status: StreamStatus;
  mode: SelectedStreamMode | null;
  streamUrl: string | null;
  errorMessage: string | null;
  startedAt: string | null;
  endedAt: string | null;
}

export interface CreateStreamInput {
  mediaId: string;
  preferredMode?: StreamMode;
}
