import React, { useState, useEffect } from "react";
import { Play, Pause, AlertCircle, CheckCircle2, RefreshCw, Search, ChevronLeft, ChevronRight, Check, ListChecks } from "lucide-react";
import { DriveFile, QueueItem, HymnSong } from "../types";
import { cn } from "../lib/utils";

interface ProcessingQueueProps {
  token: string | null;
  sourceFolderId: string;
  onQueueUpdate: (queue: QueueItem[]) => void;
  queue: QueueItem[];
}

const ITEMS_PER_PAGE = 20;

export default function ProcessingQueue({
  token,
  sourceFolderId,
  onQueueUpdate,
  queue,
}: ProcessingQueueProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Filtering & Pagination
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'processing' | 'completed' | 'failed'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Load files from Google Drive folder
  const fetchFiles = async () => {
    if (!token || !sourceFolderId) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/drive/files?folderId=${sourceFolderId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "Failed to load files from Drive");
      }
      const files: DriveFile[] = await response.json();
      
      // Initialize queue with these files, preserving existing result states if they already exist
      const existingMap = new Map(queue.map(q => [q.fileId, q]));
      const newQueue: QueueItem[] = files.map((file) => {
        const existing = existingMap.get(file.id);
        if (existing) return existing;
        return {
          fileId: file.id,
          fileName: file.name,
          status: "pending",
          progress: 0,
          error: null,
          result: null,
        };
      });

      onQueueUpdate(newQueue);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to list folder contents");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sourceFolderId) {
      fetchFiles();
    }
  }, [sourceFolderId]);

  // Handle single item process
  const processItem = async (item: QueueItem, activeToken: string): Promise<HymnSong> => {
    const response = await fetch("/api/process-image", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${activeToken}`,
      },
      body: JSON.stringify({ fileId: item.fileId }),
    });

    if (!response.ok) {
      const errData = await response.json();
      throw new Error(errData.error || `HTTP error ${response.status}`);
    }

    const data = await response.json();
    return {
      songNumber: data.songNumber || "",
      songTitle: data.songTitle || "",
      segments: data.segments || [],
      sourceFiles: [item.fileName],
    };
  };

  // Run the background processing queue loop
  useEffect(() => {
    if (!isProcessing || !token) return;

    let isMounted = true;

    const runQueue = async () => {
      // Find the next item in the queue that needs processing
      // We prioritize selected item if any, otherwise we do sequential
      const nextItem = queue.find(
        (item) =>
          item.status === "pending" && (selectedIds.size === 0 || selectedIds.has(item.fileId))
      );

      if (!nextItem) {
        setIsProcessing(false);
        return;
      }

      // Mark as processing
      const updatedQueue = queue.map((q) =>
        q.fileId === nextItem.fileId
          ? { ...q, status: "processing" as const, progress: 30 }
          : q
      );
      onQueueUpdate(updatedQueue);

      try {
        console.log(`Processing ${nextItem.fileName} in background...`);
        const result = await processItem(nextItem, token);
        
        if (!isMounted) return;

        // Mark as completed
        const completedQueue = queue.map((q) =>
          q.fileId === nextItem.fileId
            ? { ...q, status: "completed" as const, progress: 100, result, error: null }
            : q
        );
        onQueueUpdate(completedQueue);
      } catch (err: any) {
        console.error(`Error processing ${nextItem.fileName}:`, err);
        if (!isMounted) return;

        // Mark as failed
        const failedQueue = queue.map((q) =>
          q.fileId === nextItem.fileId
            ? { ...q, status: "failed" as const, progress: 100, error: err.message || "Unknown error" }
            : q
        );
        onQueueUpdate(failedQueue);
      }
    };

    const timer = setTimeout(() => {
      runQueue();
    }, 500);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [isProcessing, queue, token, selectedIds]);

  // Bulk Operations
  const handleSelectAll = () => {
    const filtered = getFilteredItems();
    const newSelected = new Set(selectedIds);
    filtered.forEach(item => newSelected.add(item.fileId));
    setSelectedIds(newSelected);
  };

  const handleSelectNone = () => {
    setSelectedIds(new Set());
  };

  const handleResetSelected = () => {
    const updated = queue.map(q => {
      if (selectedIds.has(q.fileId)) {
        return {
          ...q,
          status: 'pending' as const,
          progress: 0,
          error: null,
          result: null,
        };
      }
      return q;
    });
    onQueueUpdate(updated);
  };

  // Filtering
  const getFilteredItems = () => {
    return queue.filter((item) => {
      const matchesSearch = item.fileName.toLowerCase().includes(search.toLowerCase()) || 
        (item.result?.songTitle?.toLowerCase() || "").includes(search.toLowerCase()) ||
        (item.result?.songNumber || "").includes(search.toLowerCase());
      
      const matchesStatus =
        statusFilter === "all" || item.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  };

  const filteredItems = getFilteredItems();
  const totalItems = filteredItems.length;
  const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE) || 1;
  const paginatedItems = filteredItems.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter]);

  // Stats calculation
  const stats = {
    total: queue.length,
    pending: queue.filter((q) => q.status === "pending").length,
    processing: queue.filter((q) => q.status === "processing").length,
    completed: queue.filter((q) => q.status === "completed").length,
    failed: queue.filter((q) => q.status === "failed").length,
  };

  const handleToggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  };

  return (
    <div className="bg-[#111111] rounded-2xl border border-[#222222] shadow-xl p-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-lg font-semibold text-white">Antrean Pemrosesan Foto</h2>
          <p className="text-xs text-gray-400">Gunakan Gemini OCR untuk membaca gambar lembar kidung satu per satu</p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={fetchFiles}
            disabled={loading || isProcessing}
            className="flex items-center gap-2 px-3.5 py-2 text-sm bg-[#161616] hover:bg-[#1e1e1e] border border-[#222222] rounded-xl text-gray-300 font-medium transition disabled:opacity-50"
          >
            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
            Segarkan File
          </button>

          {isProcessing ? (
            <button
              onClick={() => setIsProcessing(false)}
              className="flex items-center gap-2 px-4 py-2 text-sm bg-amber-600 hover:bg-amber-500 rounded-xl text-white font-medium transition shadow-lg shadow-amber-600/15"
            >
              <Pause className="w-4 h-4" />
              Jeda Pemrosesan
            </button>
          ) : (
            <button
              onClick={() => {
                if (queue.length === 0) return;
                setIsProcessing(true);
              }}
              disabled={queue.length === 0 || stats.pending === 0}
              className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 rounded-xl text-white font-medium transition shadow-lg shadow-blue-600/15 disabled:opacity-40"
            >
              <Play className="w-4 h-4" />
              {selectedIds.size > 0 ? "Mulai Proses Terpilih" : "Mulai Proses Semua"}
            </button>
          )}
        </div>
      </div>

      {/* Queue Stats Dashboard */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        <div className="bg-[#161616] border border-[#222222] rounded-xl p-3.5 text-center">
          <span className="block text-2xl font-bold text-white">{stats.total}</span>
          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Total File</span>
        </div>
        <div className="bg-amber-950/20 border border-amber-900/30 rounded-xl p-3.5 text-center">
          <span className="block text-2xl font-bold text-amber-400">{stats.pending}</span>
          <span className="text-[10px] font-bold text-amber-500 uppercase tracking-wider">Antre</span>
        </div>
        <div className="bg-blue-950/20 border border-blue-900/30 rounded-xl p-3.5 text-center animate-pulse">
          <span className="block text-2xl font-bold text-blue-400">{stats.processing}</span>
          <span className="text-[10px] font-bold text-blue-500 uppercase tracking-wider">Sedang OCR</span>
        </div>
        <div className="bg-emerald-950/20 border border-emerald-900/30 rounded-xl p-3.5 text-center">
          <span className="block text-2xl font-bold text-emerald-400">{stats.completed}</span>
          <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-wider">Sukses</span>
        </div>
        <div className="bg-rose-950/20 border border-rose-900/30 rounded-xl p-3.5 text-center">
          <span className="block text-2xl font-bold text-rose-400">{stats.failed}</span>
          <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider">Gagal</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-center justify-between mb-4">
        <div className="flex flex-wrap gap-1.5 w-full md:w-auto">
          {(["all", "pending", "processing", "completed", "failed"] as const).map((filter) => (
            <button
              key={filter}
              onClick={() => setStatusFilter(filter)}
              className={cn(
                "px-3 py-1.5 text-xs font-semibold rounded-lg capitalize border transition",
                statusFilter === filter
                  ? "bg-[#1c1c1c] border-[#333333] text-white"
                  : "bg-[#111111] border-[#222222] text-gray-400 hover:bg-[#161616] hover:text-white"
              )}
            >
              {filter === "all" ? "Semua" : filter === "pending" ? "Antre" : filter === "processing" ? "Proses" : filter === "completed" ? "Sukses" : "Gagal"}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-2.5 w-4.5 h-4.5 text-gray-500" />
          <input
            type="text"
            placeholder="Cari file dalam antrean..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-sm bg-[#161616] border border-[#222222] rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
          />
        </div>
      </div>

      {/* Multi-select helper buttons */}
      <div className="flex items-center justify-between py-2 mb-3 border-b border-[#222222]">
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleSelectAll}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 bg-emerald-950/20 hover:bg-emerald-900/30 border border-emerald-900/30 px-2.5 py-1 rounded-lg transition"
          >
            Pilih Semua
          </button>
          <button
            onClick={handleSelectNone}
            className="text-xs font-semibold text-gray-400 hover:text-white bg-[#161616] hover:bg-[#1e1e1e] border border-[#222222] px-2.5 py-1 rounded-lg transition"
          >
            Bersihkan Pilihan ({selectedIds.size})
          </button>
          {selectedIds.size > 0 && (
            <button
              onClick={handleResetSelected}
              className="text-xs font-semibold text-rose-400 hover:text-rose-300 bg-rose-950/20 hover:bg-rose-900/30 border border-rose-900/30 px-2.5 py-1 rounded-lg transition"
            >
              Reset Status Terpilih
            </button>
          )}
        </div>
        <span className="text-xs text-gray-500 font-medium">
          Menampilkan {filteredItems.length} dari {queue.length} file
        </span>
      </div>

      {/* File Table */}
      <div className="overflow-x-auto border border-[#222222] rounded-xl mb-4">
        <table className="w-full text-left text-sm divide-y divide-[#222222]">
          <thead className="bg-[#161616]/60 text-xs font-bold uppercase tracking-wider text-gray-400">
            <tr>
              <th className="p-3.5 w-10 text-center">
                <input
                  type="checkbox"
                  checked={filteredItems.length > 0 && filteredItems.every(i => selectedIds.has(i.fileId))}
                  onChange={(e) => {
                    if (e.target.checked) {
                      handleSelectAll();
                    } else {
                      handleSelectNone();
                    }
                  }}
                  className="rounded border-[#333333] bg-[#161616] text-blue-600 focus:ring-blue-500/20"
                />
              </th>
              <th className="p-3.5">Nama File</th>
              <th className="p-3.5 w-36">Hasil Deteksi</th>
              <th className="p-3.5 w-32">Status</th>
              <th className="p-3.5 w-40">Progress</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#222222]">
            {loading ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-gray-500">
                  <RefreshCw className="w-6 h-6 text-blue-500 animate-spin mx-auto mb-2" />
                  Sedang membaca daftar file foto di Google Drive...
                </td>
              </tr>
            ) : paginatedItems.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-gray-500">
                  Tidak ada file yang ditemukan dalam antrean.
                </td>
              </tr>
            ) : (
              paginatedItems.map((item) => {
                const isSelected = selectedIds.has(item.fileId);
                return (
                  <tr
                    key={item.fileId}
                    className={cn(
                      "transition",
                      isSelected ? "bg-emerald-950/10 hover:bg-emerald-950/15" : "hover:bg-[#161616]/40"
                    )}
                  >
                    <td className="p-3.5 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelect(item.fileId)}
                        className="rounded border-[#333333] bg-[#161616] text-blue-600 focus:ring-blue-500/20"
                      />
                    </td>
                    <td className="p-3.5 font-medium text-gray-200 max-w-xs truncate">
                      {item.fileName}
                    </td>
                    <td className="p-3.5 text-xs text-gray-400">
                      {item.result ? (
                        <div className="font-medium text-gray-300">
                          {item.result.songNumber ? (
                            <span className="bg-[#1c1c1c] text-white px-1.5 py-0.5 rounded border border-[#2d2d2d] font-bold mr-1.5">
                              No. {item.result.songNumber}
                            </span>
                          ) : (
                            <span className="text-[10px] text-gray-500 uppercase italic mr-1.5">No. -</span>
                          )}
                          <span className="truncate max-w-[120px] inline-block align-middle">{item.result.songTitle || "Lanjutan"}</span>
                        </div>
                      ) : (
                        <span className="text-gray-500">-</span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider border",
                          item.status === "completed" && "bg-emerald-950/40 text-emerald-400 border-emerald-800/50",
                          item.status === "processing" && "bg-blue-950/40 text-blue-400 border-blue-800/50",
                          item.status === "pending" && "bg-amber-950/40 text-amber-400 border-amber-800/50",
                          item.status === "failed" && "bg-rose-950/40 text-rose-400 border-rose-800/50"
                        )}
                      >
                        {item.status === "completed" && <CheckCircle2 className="w-3.5 h-3.5" />}
                        {item.status === "processing" && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                        {item.status === "failed" && <AlertCircle className="w-3.5 h-3.5" />}
                        {item.status === "pending" ? "Antre" : item.status === "processing" ? "Proses" : item.status === "completed" ? "Sukses" : "Gagal"}
                      </span>
                      {item.error && (
                        <span className="block text-[10px] text-rose-400 mt-1 max-w-[160px] truncate" title={item.error}>
                          {item.error}
                        </span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center gap-2">
                        <div className="w-full bg-[#222222] rounded-full h-2">
                          <div
                            className={cn(
                              "h-2 rounded-full transition-all duration-300",
                              item.status === "completed" && "bg-emerald-500",
                              item.status === "processing" && "bg-blue-500",
                              item.status === "failed" && "bg-rose-500",
                              item.status === "pending" && "bg-amber-400"
                            )}
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        <span className="text-xs text-gray-500 font-medium w-8 text-right">
                          {item.progress}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls */}
      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-500 font-medium">
          Halaman {currentPage} dari {totalPages} ({totalItems} item cocok)
        </span>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="p-1.5 border border-[#222222] rounded-lg hover:bg-[#161616] text-gray-400 hover:text-white disabled:opacity-30 transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            className="p-1.5 border border-[#222222] rounded-lg hover:bg-[#161616] text-gray-400 hover:text-white disabled:opacity-30 transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
