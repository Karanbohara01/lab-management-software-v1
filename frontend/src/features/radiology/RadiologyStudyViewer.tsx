import { useState, useRef, useEffect, useCallback } from 'react';
import {
  FaMagnifyingGlassPlus,
  FaMagnifyingGlassMinus,
  FaArrowsRotate,
  FaCircleHalfStroke,
  FaPlay,
  FaPause,
  FaExpand,
  FaCompress,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import type { RadiologyStudy } from './types';

interface RadiologyStudyViewerProps {
  study: RadiologyStudy;
  className?: string;
  initialImageIndex?: number;
}

type WindowPreset = 'DEFAULT' | 'BONE' | 'LUNG' | 'SOFT_TISSUE' | 'BRAIN' | 'INVERT';

const WINDOW_PRESETS: readonly WindowPreset[] = ['DEFAULT', 'BONE', 'LUNG', 'SOFT_TISSUE', 'BRAIN', 'INVERT'];

function isWindowPreset(value: string): value is WindowPreset {
  return (WINDOW_PRESETS as readonly string[]).includes(value);
}

export function RadiologyStudyViewer({
  study,
  className = '',
  initialImageIndex = 0,
}: RadiologyStudyViewerProps) {
  const t = useT();
  // A study with no images shows nothing. It used to fall back to a stock internet photograph of a
  // stranger's chest, which the viewer then presented as this patient's acquired image.
  const images = study.images ?? [];

  const [currentIndex, setCurrentIndex] = useState(initialImageIndex);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [preset, setPreset] = useState<WindowPreset>('DEFAULT');
  const [isPlayingCine, setIsPlayingCine] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  // Cine loop effect
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isPlayingCine && images.length > 1) {
      interval = setInterval(() => {
        setCurrentIndex((prev) => (prev + 1) % images.length);
      }, 350);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isPlayingCine, images.length]);

  const handleReset = useCallback(() => {
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
    setPreset('DEFAULT');
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0) { // Left click drag
      setIsDragging(true);
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      setPan({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.deltaY < 0) {
      setZoom((z) => Math.min(z + 0.15, 4.0));
    } else {
      setZoom((z) => Math.max(z - 0.15, 0.5));
    }
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  // Window preset filter styles
  const getFilterStyle = (): string => {
    switch (preset) {
      case 'BONE':
        return 'contrast(190%) brightness(110%)';
      case 'LUNG':
        return 'contrast(140%) brightness(85%)';
      case 'SOFT_TISSUE':
        return 'contrast(130%) brightness(105%)';
      case 'BRAIN':
        return 'contrast(160%) brightness(95%)';
      case 'INVERT':
        return 'invert(100%) contrast(120%)';
      case 'DEFAULT':
      default:
        return 'contrast(105%) brightness(100%)';
    }
  };

  const currentImg = images[currentIndex] || images[0];

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col bg-neutral-950 text-white rounded-2xl overflow-hidden border border-neutral-800 shadow-2xl select-none ${className}`}
      style={{ minHeight: '480px' }}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-neutral-900/90 backdrop-blur-md border-b border-neutral-800 z-20">
        <div className="flex items-center gap-1.5 text-xs">
          <span className="font-bold text-cyan-400 mr-2 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            {t('PACS Viewer')}
          </span>
          <span className="text-neutral-400">|</span>
          <span className="font-semibold text-neutral-200">{study.modalityCode}</span>
          <span className="text-neutral-400">•</span>
          <span className="text-neutral-300">{study.bodyPart}</span>
          <span className="text-neutral-400">•</span>
          <span className="font-mono text-cyan-300">{study.accessionNumber}</span>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1 text-xs">
          {/* Zoom controls */}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(z + 0.2, 4.0))}
            className="p-1.5 rounded-lg text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors"
            title={t('Zoom In')}
            aria-label={t('Zoom In')}
          >
            <FaMagnifyingGlassPlus />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(z - 0.2, 0.5))}
            className="p-1.5 rounded-lg text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors"
            title={t('Zoom Out')}
            aria-label={t('Zoom Out')}
          >
            <FaMagnifyingGlassMinus />
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="p-1.5 rounded-lg text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors"
            title={t('Rotate 90°')}
            aria-label={t('Rotate 90°')}
          >
            <FaArrowsRotate />
          </button>
          <button
            type="button"
            onClick={() => setPreset((p) => (p === 'INVERT' ? 'DEFAULT' : 'INVERT'))}
            className={`p-1.5 rounded-lg transition-colors ${
              preset === 'INVERT' ? 'bg-cyan-600 text-white' : 'text-neutral-300 hover:bg-neutral-800'
            }`}
            title={t('Invert Contrast (Negative)')}
            aria-label={t('Invert Contrast (Negative)')}
          >
            <FaCircleHalfStroke />
          </button>

          {/* Window Preset Selector */}
          <div className="relative inline-block ml-1">
            <select
              value={preset}
              onChange={(e) => {
                if (isWindowPreset(e.target.value)) setPreset(e.target.value);
              }}
              aria-label={t('Window preset')}
              className="px-2 py-1 bg-neutral-800 border border-neutral-700 rounded-lg text-[11px] text-neutral-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="DEFAULT">{t('Window: Default')}</option>
              <option value="LUNG">{t('Window: Lung')}</option>
              <option value="BONE">{t('Window: Bone')}</option>
              <option value="SOFT_TISSUE">{t('Window: Soft Tissue')}</option>
              <option value="BRAIN">{t('Window: Brain NCCT')}</option>
            </select>
          </div>

          {/* Cine Loop Player if multi-image */}
          {images.length > 1 && (
            <button
              type="button"
              onClick={() => setIsPlayingCine(!isPlayingCine)}
              className={`p-1.5 rounded-lg ml-1 transition-colors ${
                isPlayingCine ? 'bg-amber-600 text-white' : 'text-neutral-300 hover:bg-neutral-800'
              }`}
              title={isPlayingCine ? t('Pause Cine Loop') : t('Play Cine Loop')}
              aria-label={isPlayingCine ? t('Pause Cine Loop') : t('Play Cine Loop')}
            >
              {isPlayingCine ? <FaPause /> : <FaPlay />}
            </button>
          )}

          {/* Reset View */}
          <button
            type="button"
            onClick={handleReset}
            className="px-2 py-1 text-[11px] font-semibold text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors ml-1"
          >
            {t('Reset')}
          </button>

          {/* Fullscreen */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors ml-1"
            title={isFullscreen ? t('Exit Fullscreen') : t('Fullscreen')}
            aria-label={isFullscreen ? t('Exit Fullscreen') : t('Fullscreen')}
          >
            {isFullscreen ? <FaCompress /> : <FaExpand />}
          </button>
        </div>
      </div>

      {/* Main Viewport */}
      <div
        className="relative flex-1 flex items-center justify-center overflow-hidden bg-black cursor-grab active:cursor-grabbing"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onWheel={handleWheel}
      >
        {/* DICOM Metadata Overlays (HUD) */}
        {/* Top-Left HUD */}
        <div className="absolute top-3 left-4 z-10 pointer-events-none text-xs font-mono text-cyan-400/90 leading-relaxed drop-shadow-md">
          <div className="font-bold text-sm tracking-wide">{study.patientName || t('N/A')}</div>
          <div className="text-[11px] text-neutral-400">MRN: {study.patientMrn || t('N/A')}</div>
          <div className="text-[11px] text-neutral-400">{study.patientAgeGender || t('Adult')}</div>
        </div>

        {/* Top-Right HUD */}
        <div className="absolute top-3 right-4 z-10 pointer-events-none text-xs font-mono text-right text-cyan-400/90 leading-relaxed drop-shadow-md">
          <div className="font-bold">{study.modalityCode} • {study.bodyPart}</div>
          <div className="text-[11px] text-neutral-400">{new Date(study.studyDate).toLocaleString()}</div>
          <div className="text-[11px] text-neutral-400">{t('Acc')}: {study.accessionNumber}</div>
        </div>

        {/* Bottom-Left HUD */}
        <div className="absolute bottom-16 left-4 z-10 pointer-events-none text-[11px] font-mono text-neutral-400 leading-relaxed drop-shadow-md">
          {study.kvp && <div>kVp: {study.kvp} | mAs: {study.mas || t('Auto')}</div>}
          {study.radiationDoseDlp && <div>{t('Dose DLP')}: {study.radiationDoseDlp}</div>}
          {study.technologistName && <div>{t('Tech')}: {study.technologistName}</div>}
        </div>

        {/* Bottom-Right HUD */}
        <div className="absolute bottom-16 right-4 z-10 pointer-events-none text-[11px] font-mono text-right text-neutral-400 leading-relaxed drop-shadow-md">
          <div>{t('Zoom')}: {Math.round(zoom * 100)}%</div>
          <div>{t('Preset')}: {preset}</div>
          <div>
            {t('Frame')}: {currentIndex + 1} / {images.length}
          </div>
        </div>

        {/* Image Canvas / Render Layer */}
        <div
          className="transition-transform duration-75 origin-center ease-out pointer-events-none"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
          }}
        >
          {currentImg && (
            <img
              src={currentImg.imageUrl}
              alt={currentImg.seriesDescription || t('Radiology Image')}
              className="max-h-[70vh] max-w-[90vw] object-contain rounded shadow-2xl transition-all duration-150"
              style={{
                filter: getFilterStyle(),
              }}
              draggable={false}
            />
          )}
        </div>

        {images.length === 0 && (
          <div className="z-10 px-6 text-center text-xs text-neutral-400">
            {t('No images have been acquired for this study.')}
          </div>
        )}
      </div>

      {/* Filmstrip / Multi-slice Thumbnails */}
      {images.length > 1 && (
        <div className="h-14 px-4 bg-neutral-900/95 border-t border-neutral-800 flex items-center gap-2 overflow-x-auto z-20 no-scrollbar">
          {images.map((img, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className={`relative h-11 w-11 flex-shrink-0 rounded-lg overflow-hidden border-2 transition-all ${
                currentIndex === idx
                  ? 'border-cyan-400 shadow-md scale-105'
                  : 'border-neutral-700 opacity-60 hover:opacity-100'
              }`}
            >
              <img
                src={img.thumbnailUrl || img.imageUrl}
                alt={t('Slice {n}', { n: idx + 1 })}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-0.5 right-0.5 px-1 rounded text-[9px] font-mono bg-black/80 text-white font-bold">
                {idx + 1}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
