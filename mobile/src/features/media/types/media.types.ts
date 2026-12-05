
export type MediaType = 'video' | 'audio';


export interface ApiMediaResponse {
  id: string;
  server_id: string;
  server_name: string | null;
  external_id: string;
  type: MediaType;
  title: string;
  duration: number;
  size_bytes: number;
  bitrate_kbps: number;
  video_codec: string | null;
  audio_codec: string | null;
  width: number | null;
  height: number | null;
  container: string | null;
  thumbnail_path: string | null;
  paths: Record<string, string>;
  is_available: boolean;
  created_at: string;
  updated_at: string;
}


export interface MediaItem {
  id: string;
  serverId: string;
  serverName: string | null;
  externalId: string;
  type: MediaType;
  title: string;
  duration: number;
  sizeBytes: number;
  bitrateKbps: number;
  videoCodec: string | null;
  audioCodec: string | null;
  width: number | null;
  height: number | null;
  container: string | null;
  thumbnailPath: string | null;
  paths: Record<string, string>;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ApiMediaListResponse {
  items: ApiMediaResponse[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

export interface MediaListResult {
  items: MediaItem[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export interface MediaCategory {
  id: string;
  label: string;
  count: number;
}

export interface ApiMediaCategoriesResponse {
  categories: MediaCategory[];
}

export interface MediaListArgs {
  page?: number;
  pageSize?: number;
  type?: MediaType;
  serverId?: string;
  query?: string;
  availableOnly?: boolean;
}
