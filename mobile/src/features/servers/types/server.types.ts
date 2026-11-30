export interface MediaServer {
  id: string;
  name: string;
  host: string;
  cataloguePort: number;
  createdAt: string;
}

export type NewMediaServer = Omit<
  MediaServer,
  'id' | 'createdAt'
>;
