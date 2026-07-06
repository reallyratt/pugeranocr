export interface DriveFolder {
  id: string;
  name: string;
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: number;
}

export type SegmentType = 'annotation' | 'lyrics';

export interface SongSegment {
  type: SegmentType;
  text: string; // May contain newlines for multiple lyric lines within a bait
}

export interface HymnSong {
  songNumber: string;
  songTitle: string;
  segments: SongSegment[];
  sourceFiles: string[]; // Filenames or IDs that contributed to this song
}

export interface QueueItem {
  fileId: string;
  fileName: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  error: string | null;
  result: HymnSong | null;
}

export interface AppSettings {
  fontFamily: string; // default "Calibri"
  fontSize: number; // default 12
  titleCase: 'titlecase' | 'uppercase' | 'asis';
  spaceAfterParagraph: number; // in dxa, default 120 (6pt)
  autoGroup: boolean; // default true
}
