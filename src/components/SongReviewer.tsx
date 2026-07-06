import React, { useState, useEffect } from "react";
import { FileText, ChevronDown, ChevronUp, Save, Check, RefreshCw, Trash2, Plus, Edit3, ArrowRight, AlertTriangle, CheckSquare } from "lucide-react";
import { QueueItem, HymnSong, SongSegment, SegmentType, AppSettings } from "../types";
import { cn } from "../lib/utils";

interface SongReviewerProps {
  token: string | null;
  queue: QueueItem[];
  settings: AppSettings;
  destinationFolderId: string;
}

interface GroupedSong {
  id: string; // combination of number + title, or a unique ID
  songNumber: string;
  songTitle: string;
  segments: SongSegment[];
  sourceFiles: string[];
  exportStatus: 'idle' | 'exporting' | 'completed' | 'failed';
  error: string | null;
}

export default function SongReviewer({
  token,
  queue,
  settings,
  destinationFolderId,
}: SongReviewerProps) {
  const [groupedSongs, setGroupedSongs] = useState<GroupedSong[]>([]);
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const [bulkExporting, setBulkExporting] = useState(false);

  // Grouping logic when queue completes or settings change
  useEffect(() => {
    const completedItems = queue.filter((q) => q.status === "completed" && q.result);
    if (completedItems.length === 0) {
      setGroupedSongs([]);
      return;
    }

    // Sort items by filename sequentially (e.g. Page 1, Page 2)
    const sortedItems = [...completedItems].sort((a, b) =>
      a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: 'base' })
    );

    const groups: GroupedSong[] = [];
    let currentGroup: GroupedSong | null = null;

    for (const item of sortedItems) {
      const res = item.result!;
      
      // Determine if this starts a new song or continues the previous
      const startsNewSong = res.songNumber || res.songTitle || !currentGroup;

      if (startsNewSong) {
        // Generate a stable ID for the group
        const groupNumber = res.songNumber || "Lanjutan";
        const groupTitle = res.songTitle || "Lanjutan Lagu";
        const id = `${groupNumber}-${groupTitle}-${item.fileId}`;

        currentGroup = {
          id,
          songNumber: res.songNumber,
          songTitle: res.songTitle,
          segments: [...res.segments],
          sourceFiles: [item.fileName],
          exportStatus: 'idle',
          error: null,
        };
        groups.push(currentGroup);
      } else {
        // It's a continuation page! Append its segments and source files
        currentGroup.segments.push(...res.segments);
        currentGroup.sourceFiles.push(item.fileName);
      }
    }

    setGroupedSongs(groups);
    if (groups.length > 0 && !selectedSongId) {
      setSelectedSongId(groups[0].id);
    }
  }, [queue, settings.autoGroup]);

  const activeSong = groupedSongs.find((g) => g.id === selectedSongId);

  // Update song header fields (number or title)
  const handleUpdateSongHeader = (field: 'songNumber' | 'songTitle', val: string) => {
    if (!selectedSongId) return;
    setGroupedSongs((prev) =>
      prev.map((g) => (g.id === selectedSongId ? { ...g, [field]: val } : g))
    );
  };

  // Update a single segment's text or type
  const handleUpdateSegment = (index: number, updates: Partial<SongSegment>) => {
    if (!selectedSongId || !activeSong) return;
    const newSegments = [...activeSong.segments];
    newSegments[index] = { ...newSegments[index], ...updates };
    setGroupedSongs((prev) =>
      prev.map((g) => (g.id === selectedSongId ? { ...g, segments: newSegments } : g))
    );
  };

  // Add a new segment
  const handleAddSegment = (type: SegmentType) => {
    if (!selectedSongId || !activeSong) return;
    const newSegments = [...activeSong.segments, { type, text: "" }];
    setGroupedSongs((prev) =>
      prev.map((g) => (g.id === selectedSongId ? { ...g, segments: newSegments } : g))
    );
  };

  // Delete a segment
  const handleDeleteSegment = (index: number) => {
    if (!selectedSongId || !activeSong) return;
    const newSegments = activeSong.segments.filter((_, i) => i !== index);
    setGroupedSongs((prev) =>
      prev.map((g) => (g.id === selectedSongId ? { ...g, segments: newSegments } : g))
    );
  };

  // Reorder segments
  const handleMoveSegment = (index: number, direction: 'up' | 'down') => {
    if (!selectedSongId || !activeSong) return;
    const newSegments = [...activeSong.segments];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newSegments.length) return;

    // Swap
    const temp = newSegments[index];
    newSegments[index] = newSegments[targetIndex];
    newSegments[targetIndex] = temp;

    setGroupedSongs((prev) =>
      prev.map((g) => (g.id === selectedSongId ? { ...g, segments: newSegments } : g))
    );
  };

  // Export a single song to Google Drive
  const exportSong = async (song: GroupedSong): Promise<void> => {
    if (!token) throw new Error("Google account not connected");
    if (!destinationFolderId) throw new Error("Destination folder not selected");

    // Update status in local UI state
    setGroupedSongs((prev) =>
      prev.map((g) => (g.id === song.id ? { ...g, exportStatus: 'exporting', error: null } : g))
    );

    try {
      const response = await fetch("/api/generate-docx", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          songTitle: song.songTitle,
          songNumber: song.songNumber,
          segments: song.segments,
          destinationFolderId,
          settings,
        }),
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "Failed to generate file");
      }

      setGroupedSongs((prev) =>
        prev.map((g) => (g.id === song.id ? { ...g, exportStatus: 'completed' } : g))
      );
    } catch (err: any) {
      console.error(err);
      setGroupedSongs((prev) =>
        prev.map((g) => (g.id === song.id ? { ...g, exportStatus: 'failed', error: err.message || "Export failed" } : g))
      );
      throw err;
    }
  };

  // Export all grouped songs in sequence
  const handleBulkExport = async () => {
    if (groupedSongs.length === 0) return;
    setBulkExporting(true);
    for (const song of groupedSongs) {
      if (song.exportStatus !== 'completed') {
        try {
          await exportSong(song);
        } catch (e) {
          console.error(`Bulk export failed for song ${song.songNumber}:`, e);
        }
      }
    }
    setBulkExporting(false);
  };

  if (groupedSongs.length === 0) {
    return (
      <div className="bg-[#111111] border border-[#222222] rounded-2xl p-10 text-center text-gray-500 shadow-xl">
        <FileText className="w-10 h-10 text-gray-600 mx-auto mb-3.5" />
        <h3 className="font-semibold text-white mb-1">Ruang Tinjau Lagu</h3>
        <p className="text-xs text-gray-400 max-w-sm mx-auto leading-relaxed">
          Selesaikan pemrosesan foto OCR pada antrean di atas terlebih dahulu. 
          Hasil pembacaan akan secara otomatis dikelompokkan dan ditampilkan di sini untuk ditinjau dan diedit sebelum ekspor.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Grouped Songs Sidebar (Left 4 cols) */}
      <div className="lg:col-span-4 flex flex-col bg-[#111111] rounded-2xl border border-[#222222] shadow-xl overflow-hidden h-[600px]">
        <div className="p-4.5 border-b border-[#222222] bg-[#161616]/60 flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-white text-sm">Daftar Hasil Tinjau</h3>
            <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">{groupedSongs.length} Lagu Terdeteksi</span>
          </div>
          
          <button
            onClick={handleBulkExport}
            disabled={bulkExporting || !destinationFolderId}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl transition disabled:opacity-50 shadow-lg shadow-emerald-600/15"
          >
            {bulkExporting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckSquare className="w-3.5 h-3.5" />}
            Ekspor Semua
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#222222] p-2">
          {groupedSongs.map((song) => {
            const isSelected = song.id === selectedSongId;
            return (
              <button
                key={song.id}
                onClick={() => setSelectedSongId(song.id)}
                className={cn(
                  "w-full text-left p-3.5 rounded-xl transition flex items-start gap-3.5 min-w-0 mb-1 border",
                  isSelected
                    ? "bg-[#1c1c1c] border-blue-500/50 text-white ring-1 ring-blue-500/25"
                    : "hover:bg-[#161616]/60 border-[#111111] text-gray-300"
                )}
              >
                <div className={cn(
                  "px-2.5 py-1 text-xs font-bold rounded-lg leading-none mt-0.5 uppercase shrink-0 border",
                  isSelected
                    ? "bg-blue-950/40 text-blue-400 border-blue-900/40"
                    : "bg-[#161616] text-gray-500 border-[#222222]"
                )}>
                  {song.songNumber ? `No. ${song.songNumber}` : "Lanjutan"}
                </div>
                
                <div className="flex-1 min-w-0">
                  <h4 className={cn(
                    "text-xs font-bold truncate mb-0.5",
                    isSelected ? "text-white" : "text-gray-200"
                  )}>
                    {song.songTitle || "Lanjutan Lagu"}
                  </h4>
                  <div className="flex items-center gap-1.5 text-[10px] text-gray-500 font-medium">
                    <span>{song.segments.length} baris/bait</span>
                    <span>•</span>
                    <span className="truncate max-w-[120px]">{song.sourceFiles.join(", ")}</span>
                  </div>
                </div>

                {/* Export Status Indicator */}
                <div className="shrink-0 mt-1">
                  {song.exportStatus === 'completed' && (
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" title="Sudah diekspor" />
                  )}
                  {song.exportStatus === 'exporting' && (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-500" />
                  )}
                  {song.exportStatus === 'failed' && (
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" title="Ekspor gagal" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Editor & Workspace (Right 8 cols) */}
      <div className="lg:col-span-8 bg-[#111111] rounded-2xl border border-[#222222] shadow-xl overflow-hidden h-[600px] flex flex-col">
        {activeSong ? (
          <>
            {/* Header / Meta Edit */}
            <div className="p-4.5 border-b border-[#222222] bg-[#161616]/60 flex flex-wrap gap-4 items-center justify-between">
              <div className="flex items-center gap-3 flex-1 min-w-[260px]">
                <div className="w-24">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block mb-1">No. Kidung</label>
                  <input
                    type="text"
                    value={activeSong.songNumber}
                    onChange={(e) => handleUpdateSongHeader("songNumber", e.target.value)}
                    placeholder="No. Kidung"
                    className="w-full text-xs font-bold bg-[#111111] border border-[#222222] text-white rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div className="flex-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block mb-1">Judul Kidung Adi</label>
                  <input
                    type="text"
                    value={activeSong.songTitle}
                    onChange={(e) => handleUpdateSongHeader("songTitle", e.target.value)}
                    placeholder="Masukkan judul lagu..."
                    className="w-full text-xs font-bold bg-[#111111] border border-[#222222] text-white rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => exportSong(activeSong)}
                  disabled={activeSong.exportStatus === 'exporting' || !destinationFolderId}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl transition disabled:opacity-50 shadow-lg shadow-emerald-600/15"
                >
                  {activeSong.exportStatus === 'exporting' ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : activeSong.exportStatus === 'completed' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {activeSong.exportStatus === 'exporting' ? "Mengekspor..." : activeSong.exportStatus === 'completed' ? "Selesai Ekspor" : "Ekspor DOCX"}
                </button>
              </div>
            </div>

            {/* Error banner if any */}
            {activeSong.error && (
              <div className="bg-rose-950/20 border-b border-rose-900/40 p-3 px-4.5 flex items-center gap-2.5 text-xs text-rose-400">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="font-semibold">{activeSong.error}</span>
              </div>
            )}

            {/* Workspace Editor Canvas */}
            <div className="flex-1 overflow-y-auto p-4.5 space-y-4 bg-[#0a0a0a]">
              {activeSong.segments.length === 0 ? (
                <div className="p-8 text-center text-xs text-gray-500">
                  Belum ada bagian teks. Klik tombol di bawah untuk menambahkan.
                </div>
              ) : (
                activeSong.segments.map((segment, index) => {
                  const isLyrics = segment.type === "lyrics";
                  return (
                    <div
                      key={index}
                      className={cn(
                        "group border rounded-xl p-3.5 transition flex gap-3",
                        isLyrics
                          ? "border-[#222222] bg-[#111111]/60 hover:border-blue-500/30"
                          : "border-emerald-900/40 bg-emerald-950/10 hover:border-emerald-800/50"
                      )}
                    >
                      {/* Segment Type toggle & actions */}
                      <div className="flex flex-col items-center justify-between shrink-0">
                        <select
                          value={segment.type}
                          onChange={(e) => handleUpdateSegment(index, { type: e.target.value as SegmentType })}
                          className={cn(
                            "text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-lg border focus:outline-none transition",
                            isLyrics
                              ? "bg-[#161616] border-[#222222] text-gray-300"
                              : "bg-emerald-950/30 border-emerald-900/30 text-emerald-400"
                          )}
                        >
                          <option value="lyrics" className="bg-[#111111]">Lirik</option>
                          <option value="annotation" className="bg-[#111111]">Keterangan</option>
                        </select>

                        {/* Quick actions shown on hover */}
                        <div className="flex flex-col items-center gap-1 opacity-0 group-hover:opacity-100 transition duration-150">
                          <button
                            onClick={() => handleMoveSegment(index, 'up')}
                            disabled={index === 0}
                            className="p-1 hover:bg-[#222222] rounded text-gray-500 hover:text-white transition disabled:opacity-30"
                            title="Pindah ke Atas"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleMoveSegment(index, 'down')}
                            disabled={index === activeSong.segments.length - 1}
                            className="p-1 hover:bg-[#222222] rounded text-gray-500 hover:text-white transition disabled:opacity-30"
                            title="Pindah ke Bawah"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteSegment(index)}
                            className="p-1 hover:bg-rose-950/40 rounded text-gray-500 hover:text-rose-400 transition"
                            title="Hapus Bagian"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Text Input Block */}
                      <div className="flex-1">
                        {isLyrics ? (
                          <textarea
                            value={segment.text}
                            onChange={(e) => handleUpdateSegment(index, { text: e.target.value })}
                            placeholder="Tulis baris lirik di sini..."
                            rows={3}
                            className="w-full text-xs font-mono text-gray-200 bg-[#161616] border border-[#222222] rounded-lg p-2.5 focus:outline-none focus:ring-1 focus:ring-blue-500/25 focus:border-blue-500 transition leading-relaxed resize-y"
                          />
                        ) : (
                          <input
                            type="text"
                            value={segment.text}
                            onChange={(e) => handleUpdateSegment(index, { text: e.target.value })}
                            placeholder="Contoh: Refren, Ayat 1, Koor, Antara..."
                            className="w-full text-xs font-bold text-white bg-[#161616] border border-[#222222] rounded-lg p-2.5 focus:outline-none focus:ring-1 focus:ring-emerald-500/25 focus:border-emerald-500 transition"
                          />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Quick Segment Add Bar */}
            <div className="p-3 bg-[#111111] border-t border-[#222222] flex items-center justify-center gap-3">
              <button
                onClick={() => handleAddSegment("annotation")}
                className="flex items-center gap-1 px-3 py-1.5 text-xs bg-emerald-950/20 hover:bg-emerald-900/30 text-emerald-400 font-semibold rounded-lg transition border border-emerald-900/30 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Keterangan (Refren/Ayat)
              </button>
              <button
                onClick={() => handleAddSegment("lyrics")}
                className="flex items-center gap-1 px-3 py-1.5 text-xs bg-[#161616] hover:bg-[#1e1e1e] text-gray-300 font-semibold rounded-lg transition border border-[#222222] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Baris Lirik
              </button>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-gray-500 bg-[#0a0a0a]">
            <Edit3 className="w-8 h-8 text-gray-600 mb-2" />
            <span className="text-sm font-medium">Pilih lagu di sebelah kiri untuk melihat detail</span>
          </div>
        )}
      </div>
    </div>
  );
}
