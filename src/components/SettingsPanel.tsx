import React from "react";
import { Settings, Info } from "lucide-react";
import { AppSettings } from "../types";

interface SettingsPanelProps {
  settings: AppSettings;
  onUpdateSettings: (settings: AppSettings) => void;
}

const FONTS = [
  { label: "Calibri (Default)", value: "Calibri" },
  { label: "Arial", value: "Arial" },
  { label: "Times New Roman", value: "Times New Roman" },
  { label: "Georgia", value: "Georgia" },
  { label: "Segoe UI", value: "Segoe UI" },
];

const SIZES = [10, 11, 12, 13, 14, 16];

const CASING_OPTIONS = [
  { label: "Kapital Tiap Kata (Title Case)", value: "titlecase" },
  { label: "HURUF BESAR SEMUA (UPPERCASE)", value: "uppercase" },
  { label: "Sesuai Teks Asli (As Is)", value: "asis" },
];

const SPACING_OPTIONS = [
  { label: "Sempit (4 pt / 80 dxa)", value: 80 },
  { label: "Normal (6 pt / 120 dxa)", value: 120 },
  { label: "Sedang (8 pt / 160 dxa)", value: 160 },
  { label: "Lebar (12 pt / 240 dxa)", value: 240 },
];

export default function SettingsPanel({ settings, onUpdateSettings }: SettingsPanelProps) {
  const handleChange = (key: keyof AppSettings, value: any) => {
    onUpdateSettings({
      ...settings,
      [key]: value,
    });
  };

  return (
    <div className="bg-[#111111] border border-[#222222] rounded-2xl shadow-xl p-6">
      <div className="flex items-center gap-2 mb-6">
        <Settings className="w-5 h-5 text-gray-400" />
        <div>
          <h2 className="text-lg font-semibold text-white">Pengaturan Format Dokumen</h2>
          <p className="text-xs text-gray-400">Sesuaikan tata letak dan opsi tipografi file Word (.docx) hasil ekspor</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Font Family */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-gray-300">Jenis Font (Default)</label>
          <select
            value={settings.fontFamily}
            onChange={(e) => handleChange("fontFamily", e.target.value)}
            className="w-full text-sm bg-[#161616] border border-[#222222] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
          >
            {FONTS.map((font) => (
              <option key={font.value} value={font.value} className="bg-[#161616]">
                {font.label}
              </option>
            ))}
          </select>
        </div>

        {/* Font Size */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-gray-300">Ukuran Font</label>
          <select
            value={settings.fontSize}
            onChange={(e) => handleChange("fontSize", Number(e.target.value))}
            className="w-full text-sm bg-[#161616] border border-[#222222] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
          >
            {SIZES.map((size) => (
              <option key={size} value={size} className="bg-[#161616]">
                {size} pt
              </option>
            ))}
          </select>
        </div>

        {/* Casing of Song Title */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-gray-300">Format Judul Lagu</label>
          <select
            value={settings.titleCase}
            onChange={(e) => handleChange("titleCase", e.target.value)}
            className="w-full text-sm bg-[#161616] border border-[#222222] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
          >
            {CASING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-[#161616]">
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Space After Paragraph */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-gray-300">Jarak Antar Bait (Space After)</label>
          <select
            value={settings.spaceAfterParagraph}
            onChange={(e) => handleChange("spaceAfterParagraph", Number(e.target.value))}
            className="w-full text-sm bg-[#161616] border border-[#222222] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
          >
            {SPACING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-[#161616]">
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Auto Grouping Toggle */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-gray-300">Pengelompokan Otomatis</label>
          <div className="flex items-center gap-2 h-[45px]">
            <input
              type="checkbox"
              id="autoGroup"
              checked={settings.autoGroup}
              onChange={(e) => handleChange("autoGroup", e.target.checked)}
              className="w-4 h-4 text-blue-500 border-[#222222] bg-[#161616] rounded focus:ring-blue-500/20 transition cursor-pointer"
            />
            <label htmlFor="autoGroup" className="text-sm font-medium text-gray-400 select-none cursor-pointer">
              Gabung halaman dengan No. Lagu sama
            </label>
          </div>
        </div>
      </div>

      <div className="flex gap-2.5 bg-[#161616] border border-[#222222] rounded-xl p-4.5 mt-5">
        <Info className="w-5 h-5 text-gray-400 shrink-0 mt-0.5" />
        <p className="text-xs text-gray-400 leading-relaxed">
          <strong>Aturan Format Default:</strong> Judul dicetak <strong>tebal (bold) tengah</strong>.
          Keterangan (seperti Refren, Ayat) diletakkan di <strong>sebelah kiri, miring (italic)</strong> tanpa spasi setelah paragraf.
          Lirik lagu diletakkan di <strong>tengah, miring (italic)</strong>. Jarak antar bait hanya diaktifkan di baris akhir bait lirik tersebut.
        </p>
      </div>
    </div>
  );
}
