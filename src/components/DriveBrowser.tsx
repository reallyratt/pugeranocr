import React, { useState, useEffect } from "react";
import { Folder, Search, Check, RefreshCw, AlertTriangle } from "lucide-react";
import { DriveFolder } from "../types";

interface DriveBrowserProps {
  token: string | null;
  selectedSourceId: string;
  selectedSourceName: string;
  selectedDestId: string;
  selectedDestName: string;
  onSelectSource: (id: string, name: string) => void;
  onSelectDest: (id: string, name: string) => void;
}

export default function DriveBrowser({
  token,
  selectedSourceId,
  selectedSourceName,
  selectedDestId,
  selectedDestName,
  onSelectSource,
  onSelectDest,
}: DriveBrowserProps) {
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<'source' | 'dest'>('source');

  const fetchFolders = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/drive/folders", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "Failed to load folders");
      }
      const data = await response.json();
      setFolders(data);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Something went wrong while listing folders.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchFolders();
    }
  }, [token]);

  const filteredFolders = folders.filter((folder) =>
    folder.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="bg-[#111111] rounded-2xl border border-[#222222] shadow-xl p-6 overflow-hidden">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-white">Folder Google Drive</h2>
          <p className="text-xs text-gray-400">Tentukan folder sumber foto Kidung Adi dan folder tujuan ekspor .docx</p>
        </div>
        <button
          onClick={fetchFolders}
          disabled={loading}
          className="p-2 hover:bg-[#1c1c1c] rounded-lg text-gray-400 hover:text-white transition disabled:opacity-50"
          title="Segarkan Folder"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Selection Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <button
          onClick={() => setActiveTab('source')}
          className={`flex flex-col items-start p-4 rounded-xl border text-left transition ${
            activeTab === 'source'
              ? "border-emerald-500 bg-emerald-950/20 text-emerald-300 ring-1 ring-emerald-500/25"
              : "border-[#222222] bg-[#161616]/60 hover:bg-[#1a1a1a] text-gray-400"
          }`}
        >
          <span className={`text-[10px] font-bold tracking-wider uppercase mb-1 ${
            activeTab === 'source' ? "text-emerald-400" : "text-gray-500"
          }`}>1. Folder Sumber Foto</span>
          <div className="flex items-center gap-2 w-full">
            <Folder className={`w-5 h-5 shrink-0 ${
              activeTab === 'source' ? "text-emerald-400" : "text-gray-500"
            }`} />
            <span className={`text-sm font-medium truncate w-full ${
              activeTab === 'source' ? "text-white font-semibold" : "text-gray-300"
            }`}>
              {selectedSourceName || "Pilih folder sumber..."}
            </span>
          </div>
        </button>

        <button
          onClick={() => setActiveTab('dest')}
          className={`flex flex-col items-start p-4 rounded-xl border text-left transition ${
            activeTab === 'dest'
              ? "border-blue-500 bg-blue-950/20 text-blue-300 ring-1 ring-blue-500/25"
              : "border-[#222222] bg-[#161616]/60 hover:bg-[#1a1a1a] text-gray-400"
          }`}
        >
          <span className={`text-[10px] font-bold tracking-wider uppercase mb-1 ${
            activeTab === 'dest' ? "text-blue-400" : "text-gray-500"
          }`}>2. Folder Tujuan DOCX</span>
          <div className="flex items-center gap-2 w-full">
            <Folder className={`w-5 h-5 shrink-0 ${
              activeTab === 'dest' ? "text-blue-400" : "text-gray-500"
            }`} />
            <span className={`text-sm font-medium truncate w-full ${
              activeTab === 'dest' ? "text-white font-semibold" : "text-gray-300"
            }`}>
              {selectedDestName || "Pilih folder tujuan..."}
            </span>
          </div>
        </button>
      </div>

      {/* Search Input */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-2.5 w-4.5 h-4.5 text-gray-500" />
        <input
          type="text"
          placeholder={`Cari folder untuk ${activeTab === 'source' ? 'sumber foto' : 'tujuan ekspor'}...`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2 text-sm bg-[#161616] border border-[#222222] rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
        />
      </div>

      {/* Folder Selection List */}
      <div className="max-h-[220px] overflow-y-auto border border-[#222222] rounded-xl divide-y divide-[#222222]">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-10 gap-2">
            <RefreshCw className="w-6 h-6 text-blue-500 animate-spin" />
            <span className="text-xs text-gray-400 font-medium">Memuat folder dari Google Drive...</span>
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 p-4 text-rose-400 bg-rose-950/20 border border-rose-900/40 rounded-xl m-2">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span className="text-xs font-medium">{error}</span>
          </div>
        ) : filteredFolders.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            Tidak ada folder yang cocok. Silakan buat folder baru di Google Drive terlebih dahulu.
          </div>
        ) : (
          filteredFolders.map((folder) => {
            const isSource = selectedSourceId === folder.id;
            const isDest = selectedDestId === folder.id;
            const isSelected = activeTab === 'source' ? isSource : isDest;

            return (
              <button
                key={folder.id}
                onClick={() => {
                  if (activeTab === 'source') {
                    onSelectSource(folder.id, folder.name);
                  } else {
                    onSelectDest(folder.id, folder.name);
                  }
                }}
                className={`w-full flex items-center justify-between p-3.5 text-left transition hover:bg-[#161616]/70 ${
                  isSelected ? "bg-[#161616]/40" : ""
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Folder className={`w-5 h-5 shrink-0 ${
                    isSelected
                      ? activeTab === 'source' ? "text-emerald-400" : "text-blue-400"
                      : "text-gray-500"
                  }`} />
                  <span className={`text-sm truncate ${
                    isSelected ? "text-white font-medium" : "text-gray-300"
                  }`}>
                    {folder.name}
                  </span>
                </div>
                
                {isSelected && (
                  <span className={`flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    activeTab === 'source' 
                      ? "bg-emerald-950/30 text-emerald-400 border-emerald-800/40" 
                      : "bg-blue-950/30 text-blue-400 border-blue-800/40"
                  }`}>
                    <Check className="w-3 h-3" />
                    {activeTab === 'source' ? 'Sumber' : 'Tujuan'}
                  </span>
                )}
                
                {!isSelected && (isSource || isDest) && (
                  <span className="text-[9px] font-bold uppercase tracking-wider bg-[#1c1c1c] text-gray-500 border border-[#2d2d2d] px-2 py-0.5 rounded-full">
                    {isSource ? 'Sumber' : 'Tujuan'}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
