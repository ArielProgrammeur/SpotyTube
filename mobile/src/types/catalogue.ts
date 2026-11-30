
export type Protocole =
  | 'http'
  | 'hls'
  | 'hls_vod'
  | 'rtsp'
  | 'webrtc';

export interface ProtocolConfig {
  scheme: string;
  port: number;
}

export interface Media {
  id: string;
  type: 'video' | 'audio';
  title: string;
  duration: number;
  size_bytes: number;
  bitrate_kbps: number;
  audio_codec: string | null;
  video_codec?: string;
  width?: number;
  height?: number;
  thumbnail?: string | null;
  paths: Partial<Record<Protocole, string>>;
}

export interface Catalogue {
  version: number;
  generated: string;
  protocols: Partial<Record<Protocole, ProtocolConfig>>;
  items: Media[];
}
