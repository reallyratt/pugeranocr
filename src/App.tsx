import React, { useState, useEffect } from "react";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  signOut,
  User,
} from "firebase/auth";
import { Music, FolderInput, LogOut, ArrowRight, CheckCircle2, ChevronRight, HelpCircle, FileText, RefreshCw } from "lucide-react";
import firebaseConfig from "../firebase-applet-config.json";

// Import custom types and components
import { DriveFolder, DriveFile, QueueItem, AppSettings } from "./types";
import DriveBrowser from "./components/DriveBrowser";
import SettingsPanel from "./components/SettingsPanel";
import ProcessingQueue from "./components/ProcessingQueue";
import SongReviewer from "./components/SongReviewer";

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// Configure Google OAuth Provider with Drive Scopes
const provider = new GoogleAuthProvider();
provider.addScope("https://www.googleapis.com/auth/drive");

const DEFAULT_SETTINGS: AppSettings = {
  fontFamily: "Calibri",
  fontSize: 12,
  titleCase: "titlecase",
  spaceAfterParagraph: 120, // 6pt
  autoGroup: true,
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [signingIn, setSigningIn] = useState(false);

  // App settings state
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem("hymn_ocr_settings");
    return saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
  });

  // Folder selections
  const [sourceId, setSourceId] = useState(() => localStorage.getItem("hymn_source_id") || "");
  const [sourceName, setSourceName] = useState(() => localStorage.getItem("hymn_source_name") || "");
  const [destId, setDestId] = useState(() => localStorage.getItem("hymn_dest_id") || "");
  const [destName, setDestName] = useState(() => localStorage.getItem("hymn_dest_name") || "");

  // Processing Queue
  const [queue, setQueue] = useState<QueueItem[]>([]);

  // Track settings changes and save
  useEffect(() => {
    localStorage.setItem("hymn_ocr_settings", JSON.stringify(settings));
  }, [settings]);

  // Keep track of auth changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        // Firebase does not persist Google Access Token.
        // Therefore, we prompt popup sign-in if token is missing.
      } else {
        setUser(null);
        setToken(null);
      }
      setLoadingAuth(false);
    });
    return unsubscribe;
  }, []);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setToken(credential.accessToken);
        setUser(result.user);
      } else {
        throw new Error("Gagal mengambil Google Access Token dari Firebase Auth.");
      }
    } catch (error) {
      console.error("Sign-in error:", error);
      alert("Sign in gagal. Silakan coba kembali dan pastikan Anda mengizinkan akses Google Drive.");
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setToken(null);
      setUser(null);
    } catch (error) {
      console.error("Sign-out error:", error);
    }
  };

  const handleSelectSource = (id: string, name: string) => {
    setSourceId(id);
    setSourceName(name);
    localStorage.setItem("hymn_source_id", id);
    localStorage.setItem("hymn_source_name", name);
  };

  const handleSelectDest = (id: string, name: string) => {
    setDestId(id);
    setDestName(name);
    localStorage.setItem("hymn_dest_id", id);
    localStorage.setItem("hymn_dest_name", name);
  };

  const isConfigured = sourceId && destId;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-gray-200 font-sans selection:bg-blue-950 selection:text-blue-200">
      {/* Header Bar */}
      <header className="sticky top-0 z-50 bg-[#0c0c0c]/90 backdrop-blur-md border-b border-[#222222] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600/10 rounded-xl flex items-center justify-center text-blue-400">
            <Music className="w-5.5 h-5.5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white leading-none mb-1">Kidung Adi OCR Processor</h1>
            <span className="text-[10px] bg-blue-950/30 text-blue-400 font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-blue-900/40">
              Javanese Hymn Converter
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-3.5">
              <div className="text-right hidden sm:block">
                <span className="block text-xs font-bold text-gray-200 leading-tight">{user.displayName}</span>
                <span className="block text-[10px] text-gray-500 font-medium truncate max-w-[160px]">{user.email}</span>
              </div>
              <img
                src={user.photoURL || ""}
                alt={user.displayName || "Avatar"}
                className="w-8 h-8 rounded-full border border-[#222222] shadow-sm"
                referrerPolicy="no-referrer"
              />
              <button
                onClick={handleSignOut}
                className="flex items-center gap-1.5 p-2 px-3 text-xs bg-[#1a1a1a] hover:bg-[#222222] border border-[#333] text-gray-300 font-bold rounded-xl transition"
                title="Keluar"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          ) : (
            !loadingAuth && (
              <button
                onClick={handleSignIn}
                disabled={signingIn}
                className="gsi-material-button font-bold text-sm shadow-sm transition"
              >
                Sign in dengan Google
              </button>
            )
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Auth Gate Screen */}
        {loadingAuth ? (
          <div className="flex flex-col items-center justify-center py-40 gap-3">
            <RefreshCw className="w-8 h-8 text-blue-500 animate-spin" />
            <span className="text-sm text-gray-400 font-medium">Memverifikasi sesi masuk...</span>
          </div>
        ) : !user || !token ? (
          <div className="max-w-xl mx-auto bg-[#111111] rounded-3xl border border-[#222222] shadow-2xl p-8 py-12 text-center mt-12">
            <div className="w-16 h-16 bg-blue-950/40 border border-blue-900/40 text-blue-400 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-sm">
              <FileText className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-extrabold text-white mb-2">Selamat Datang di Kidung Adi OCR Processor</h2>
            <p className="text-sm text-gray-400 mb-8 leading-relaxed max-w-sm mx-auto">
              Masuk menggunakan akun Google Anda untuk mengakses folder foto nyanyian gereja di Google Drive dan mengekspor hasilnya langsung ke file Word (.docx) terformat.
            </p>
            <button
              onClick={handleSignIn}
              disabled={signingIn}
              className="w-full inline-flex items-center justify-center gap-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm py-3.5 px-6 rounded-2xl shadow-lg shadow-blue-600/15 transition active:scale-98 disabled:opacity-50"
            >
              {signingIn ? (
                <RefreshCw className="w-4.5 h-4.5 animate-spin" />
              ) : (
                <svg className="w-4.5 h-4.5" viewBox="0 0 24 24">
                  <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
              )}
              {signingIn ? "Menghubungkan akun..." : "Sign in dengan Akun Google"}
            </button>
            
            <div className="mt-8 flex items-center justify-center gap-1.5 text-[11px] text-gray-500 font-semibold uppercase tracking-wider">
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              Diotentikasi Aman melalui Firebase & Google Drive API
            </div>
          </div>
        ) : (
          /* Main Application Workspace */
          <div className="space-y-8 animate-fade-in">
            {/* Step 1: Browse Folders */}
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center">1</span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Pilih Folder Google Drive</h3>
              </div>
              <DriveBrowser
                token={token}
                selectedSourceId={sourceId}
                selectedSourceName={sourceName}
                selectedDestId={destId}
                selectedDestName={destName}
                onSelectSource={handleSelectSource}
                onSelectDest={handleSelectDest}
              />
            </section>

            {/* Step 2: Configure Settings */}
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center">2</span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Sesuaikan Pengaturan Format</h3>
              </div>
              <SettingsPanel settings={settings} onUpdateSettings={setSettings} />
            </section>

            {/* Step 3: Run Batch OCR Queue */}
            <section className={sourceId ? "space-y-4" : "opacity-40 pointer-events-none space-y-4 transition"}>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center">3</span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Jalankan Batch OCR Gambar</h3>
              </div>
              {sourceId ? (
                <ProcessingQueue
                  token={token}
                  sourceFolderId={sourceId}
                  queue={queue}
                  onQueueUpdate={setQueue}
                />
              ) : (
                <div className="bg-[#111111] border border-[#222222] rounded-2xl p-8 text-center text-gray-500 text-xs font-semibold">
                  Selesaikan "Langkah 1: Pilih Folder" terlebih dahulu untuk memuat antrean file gambar.
                </div>
              )}
            </section>

            {/* Step 4: Song Review & Word Export Workspace */}
            <section className={isConfigured && queue.some(q => q.status === "completed") ? "space-y-4" : "opacity-40 pointer-events-none space-y-4 transition"}>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center">4</span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Tinjau & Ekspor Lagu</h3>
              </div>
              {isConfigured && queue.some(q => q.status === "completed") ? (
                <SongReviewer
                  token={token}
                  queue={queue}
                  settings={settings}
                  destinationFolderId={destId}
                />
              ) : (
                <div className="bg-[#111111] border border-[#222222] rounded-2xl p-8 text-center text-gray-500 text-xs font-semibold">
                  Tinjauan lagu akan terbuka secara otomatis setelah minimal ada 1 file gambar yang berhasil diproses dengan OCR pada Langkah 3.
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
