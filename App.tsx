import { 
  Layout, Share2, Download, X, Plus, Trash2, FileImage, FileText, ChevronDown, 
  Undo2, Redo2, Type, Square, Heart, Camera, BarChart3, Upload, Layers,
  HelpCircle, CheckCircle2, Circle, Settings, RefreshCcw, ChevronRight, ChevronLeft,
  Users, MessageSquare, MousePointer2, Wand, GripHorizontal, Maximize, Target,
  Info, Copy, Palette as PaletteIcon, Activity, ArrowRight, Mail, ExternalLink,
  Sun, Moon, Bug, Globe, Cloud, Zap, BookOpen, Hand, Database, Play, Square as SquareIcon, Video, Eye, Maximize2, Wand2, Book, Sparkles, Image as ImageIcon
} from 'lucide-react';
import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { SidebarTab, PresenceUser } from './types';
import SidebarLeft from './components/SidebarLeft';
import SidebarRight from './components/SidebarRight';
import SettingsCommandCenter from './components/SettingsCommandCenter';
import ProGuide from './components/ProGuide';
import Canvas from './components/Canvas';
import DataEditor from './components/DataEditor';
import RebrandGallery, { ThemeDefinition } from './components/RebrandGallery';
import SupportDrawer from './components/SupportDrawer';
import { Canvas as FabricCanvas, FabricObject, IText, TMat2D } from 'fabric';
import { motion, AnimatePresence } from 'framer-motion';
import { useBrand } from './contexts/BrandContext';
import { useTheme } from './contexts/ThemeContext';
import { startTutorial } from './services/tutorialService';
import { prepareForAnimation, playEntranceAnimation } from './utils/animationUtils';
import { visionSimulatorModes } from './utils/accessibilityUtils';
import { reflowCanvas, CanvasFormat } from './utils/layoutUtils';

const m = motion as any;

const MOCK_USERS: PresenceUser[] = [
  { id: '1', name: 'Alex M.', color: '#F87171', cursorX: 100, cursorY: 100, status: 'online' },
  { id: '2', name: 'Jordan', color: '#34D399', cursorX: 500, cursorY: 300, status: 'focus' },
];

const App: React.FC = () => {
  const [view, setView] = useState<'launchpad' | 'editor'>('launchpad');
  const [projectName, setProjectName] = useState('my studio');
  const [activeTab, setActiveTab] = useState<SidebarTab | null>(null);
  const [canvas, setCanvas] = useState<FabricCanvas | null>(null);
  const [selectedObject, setSelectedObject] = useState<FabricObject | null>(null);
  const [showSettingsCenter, setShowSettingsCenter] = useState(false);
  const [showRebrandGallery, setShowRebrandGallery] = useState(false);
  const [showProGuide, setShowProGuide] = useState(false);
  const [showSupportDrawer, setShowSupportDrawer] = useState(false);
  const [isPanMode, setIsPanMode] = useState(false);
  const [showHelpDrawer, setShowHelpDrawer] = useState(false);
  const [presence, setPresence] = useState<PresenceUser[]>(MOCK_USERS);
  const [editingChart, setEditingChart] = useState<FabricObject | null>(null);
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  
  // Motion & Export State
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [isExportingVideo, setIsExportingVideo] = useState(false);

  // History state
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const isProcessingHistory = useRef(false);

  const { brandKit, workspaceSettings, updateWorkspaceSettings, updateBrandKit } = useBrand();
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const saveState = useCallback(() => {
    if (!canvas || isProcessingHistory.current || isPreviewMode) return;
    const json = JSON.stringify(canvas.toJSON(['customType', 'chartData', 'chartType', 'id', 'animationSettings', 'altText']));
    setUndoStack(prev => {
      if (prev.length > 0 && prev[prev.length - 1] === json) return prev;
      return [...prev, json].slice(-50);
    });
    setRedoStack([]);
  }, [canvas, isPreviewMode]);

  const handleFormatChange = (newFormat: CanvasFormat) => {
    if (!canvas) return;
    updateWorkspaceSettings({ canvasSize: newFormat as any });
    reflowCanvas(canvas, newFormat);
    centerView();
    saveState();
  };

  const handleApplyTheme = (newTheme: ThemeDefinition) => {
    if (!canvas) return;

    // Update global brand kit so new objects use the new theme
    updateBrandKit({
      primaryColor: newTheme.primary,
      background: newTheme.background
    });

    // Apply to existing canvas
    canvas.backgroundColor = newTheme.background;
    
    canvas.getObjects().forEach(obj => {
      if (obj.excludeFromExport) return; // Skip guidelines, etc.

      if (obj.type === 'i-text' || obj.type === 'text') {
        obj.set('fill', newTheme.text);
      } else if ((obj as any).customType === 'chart') {
        // Charts have a specialized update method that now accepts a new primary color
        (obj as any).updateChart?.((obj as any).chartData, newTheme.primary);
      } else {
        // Shapes, icons, etc.
        obj.set('fill', newTheme.primary);
        // If it's a group (like an icon), recursively update children
        if ((obj as any).getObjects) {
          (obj as any).getObjects().forEach((child: any) => child.set('fill', newTheme.primary));
        }
      }
    });

    canvas.renderAll();
    setShowRebrandGallery(false);
    saveState();
  };

  const runPreviewSequence = async () => {
    if (!canvas) return;
    canvas.discardActiveObject();
    canvas.selection = false;
    canvas.getObjects().forEach(o => { o.selectable = false; o.evented = false; prepareForAnimation(o); });
    canvas.renderAll();
    setIsPreviewMode(true);
    setTimeout(() => {
      canvas.getObjects().forEach(o => { if (!o.excludeFromExport) playEntranceAnimation(o, canvas); });
    }, 100);
  };

  const stopPreview = () => {
    setIsPreviewMode(false);
    if (!canvas) return;
    canvas.selection = true;
    canvas.getObjects().forEach(o => { o.selectable = true; o.evented = true; o.set('opacity', 1); });
    canvas.renderAll();
  };

  const handleExportVideo = async () => {
    if (!canvas) return;
    setIsExportingVideo(true);
    const stream = canvas.getElement().captureStream(60);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${projectName}-motion.webm`;
      link.click();
      setIsExportingVideo(false);
      stopPreview();
    };
    recorder.start();
    await runPreviewSequence();
    setTimeout(() => recorder.stop(), 6000);
  };

  const centerView = () => {
    if (!canvas) return;
    const canvasWidth = canvas.width || 800;
    const canvasHeight = canvas.height || 1131;
    const availableWidth = window.innerWidth - (isMobile ? 0 : 700);
    const availableHeight = window.innerHeight - 250;
    const scale = Math.min((availableWidth * 0.9) / canvasWidth, (availableHeight * 0.9) / canvasHeight);
    canvas.setZoom(scale);
    canvas.viewportTransform[4] = (window.innerWidth - canvasWidth * scale) / 2;
    canvas.viewportTransform[5] = (window.innerHeight - canvasHeight * scale) / 2;
    canvas.renderAll();
  };

  const dockItems: { id: SidebarTab; icon: any; label: string }[] = [
    { id: 'Hand', icon: Hand, label: 'Pan' },
    { id: 'Templates', icon: Layout, label: 'Theme' },
    { id: 'Text', icon: Type, label: 'Text' },
    { id: 'Uploads', icon: ImageIcon, label: 'Media' },
    { id: 'Shapes', icon: Square, label: 'Shape' },
    { id: 'Icons', icon: Heart, label: 'Icon' },
    { id: 'Charts', icon: BarChart3, label: 'Chart' },
  ];

  const surfaceFormats: CanvasFormat[] = ['A4 Print', 'Instagram Story', 'LinkedIn Post'];

  const handleDockClick = (id: SidebarTab) => {
    if (id === 'Hand') {
      setIsPanMode(!isPanMode);
      setActiveTab(null);
    } else {
      setIsPanMode(false);
      setActiveTab(activeTab === id ? null : id);
    }
  };

  return (
    <div className={`flex flex-col h-screen w-screen overflow-hidden bg-[#FAFAFA] dark:bg-[#050505] white-glitters:bg-[#ffffff] text-[#050505] dark:text-slate-100 transition-colors duration-500 ${isPanMode ? 'cursor-grab' : ''}`}>
      <AnimatePresence>
        {view === 'launchpad' ? (
          <m.div key="launchpad" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.9, filter: 'blur(20px)' }} className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#FAFAFA] dark:bg-[#050505] white-glitters:bg-[#ffffff]">
            <m.button onClick={toggleTheme} className="absolute top-8 right-8 p-4 rounded-2xl bg-[#050505]/5 dark:bg-white/5 white-glitters:bg-black/5 border border-[#050505]/10 dark:border-white/10 white-glitters:border-black/10 hover:scale-110 active:scale-95 flex items-center justify-center">
              {theme === 'dark' ? <Sun className="w-5 h-5" /> : theme === 'light' ? <Moon className="w-5 h-5" /> : <Sparkles className="w-5 h-5 text-indigo-500" />}
            </m.button>
            <div className="relative z-10 flex flex-col items-center gap-12 text-center px-6">
              <m.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 1 }} className="flex flex-col items-center">
                <div className="bg-indigo-600/10 p-4 rounded-3xl mb-8 border border-indigo-500/20"><Layers className="w-12 h-12 text-indigo-500" /></div>
                <h1 className="text-6xl md:text-8xl font-black heading-font tracking-tighter text-[#050505] dark:text-white white-glitters:text-black">infocraft</h1>
                <p className="text-xs md:text-sm font-bold uppercase tracking-[0.5em] text-slate-500 mt-4">Creative Data Studio</p>
              </m.div>
              <button onClick={() => setView('editor')} className="px-10 py-5 bg-indigo-600 text-white rounded-full font-black text-xs md:text-sm uppercase tracking-[0.2em] shadow-2xl hover:bg-indigo-500 active:scale-95 flex items-center gap-4 border border-white/10">Start Creating <ArrowRight className="w-5 h-5" /></button>
            </div>
          </m.div>
        ) : (
          <m.div key="editor" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 flex flex-col h-screen w-screen bg-[#EAEAEA] dark:bg-[#050505] white-glitters:bg-[#f5f5f5]">
            <m.header className="fixed top-4 left-1/2 -translate-x-1/2 h-14 flex items-center justify-between px-4 md:px-8 glass-bento w-[95%] max-w-6xl z-50">
              <div className="flex items-center gap-3">
                <div onClick={() => setView('launchpad')} className="bg-[#6366F1] p-1.5 rounded-lg shrink-0 cursor-pointer"><Layers className="w-4 h-4 md:w-5 md:h-5 text-white" /></div>
                
                {/* Master Guide Button */}
                {!isMobile && (
                  <button 
                    onClick={() => setShowProGuide(true)}
                    className="flex items-center gap-2 px-3 py-1.5 bg-black/5 dark:bg-white/5 white-glitters:bg-black/5 rounded-full text-[9px] font-black uppercase tracking-widest text-slate-500 hover:text-white dark:hover:text-white white-glitters:hover:text-black transition-all border border-black/5 dark:border-white/5 white-glitters:border-black/5"
                  >
                    <Book className="w-3.5 h-3.5" />
                    Master Class
                  </button>
                )}

                {/* RE-BRAND Button */}
                {!isMobile && (
                  <button 
                    onClick={() => setShowRebrandGallery(true)}
                    className="flex items-center gap-2 px-4 py-1.5 bg-indigo-600 text-white rounded-full text-[9px] font-black uppercase tracking-widest hover:bg-indigo-500 transition-all shadow-lg shadow-indigo-600/20"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    RE-BRAND
                  </button>
                )}

                {/* Surface Resizer Dropdown */}
                {!isMobile && (
                  <div className="relative group">
                    <button className="flex items-center gap-2 px-3 py-1.5 bg-black/5 dark:bg-white/5 white-glitters:bg-black/5 rounded-full text-[9px] font-black uppercase tracking-widest text-slate-500 hover:text-indigo-400 transition-all border border-black/5 dark:border-white/5 white-glitters:border-black/5 group-hover:border-indigo-500/30">
                      <Maximize2 className="w-3.5 h-3.5" />
                      {workspaceSettings.canvasSize || 'A4 Print'}
                      <ChevronDown className="w-3 h-3" />
                    </button>
                    <div className="absolute top-full left-0 mt-2 w-48 bg-[#0A0A0A]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-all p-2 z-[60]">
                      {surfaceFormats.map((format) => (
                        <button 
                          key={format}
                          onClick={() => handleFormatChange(format)}
                          className={`w-full text-left px-4 py-2.5 rounded-xl text-[9px] font-bold uppercase tracking-widest transition-all ${workspaceSettings.canvasSize === format ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
                        >
                          {format}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Vision Simulator Dropdown */}
                {!isMobile && (
                  <div className="relative group">
                    <button className="flex items-center gap-2 px-3 py-1.5 bg-black/5 dark:bg-white/5 white-glitters:bg-black/5 rounded-full text-[9px] font-black uppercase tracking-widest text-slate-500 hover:text-indigo-400 transition-all border border-black/5 dark:border-white/5 white-glitters:border-black/5 group-hover:border-indigo-500/30">
                      <Eye className="w-3.5 h-3.5" />
                      {visionSimulatorModes.find(m => m.id === workspaceSettings.visionMode)?.label || 'Vision Mode'}
                      <ChevronDown className="w-3 h-3" />
                    </button>
                    <div className="absolute top-full left-0 mt-2 w-56 bg-[#0A0A0A]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-all p-2 z-[60]">
                      {visionSimulatorModes.map((mode) => (
                        <button 
                          key={mode.id}
                          onClick={() => updateWorkspaceSettings({ visionMode: mode.id as any })}
                          className={`w-full text-left px-4 py-2.5 rounded-xl text-[9px] font-bold uppercase tracking-widest transition-all ${workspaceSettings.visionMode === mode.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {!isPreviewMode ? (
                  <button onClick={runPreviewSequence} className="flex items-center gap-2 px-4 py-2 bg-indigo-500/10 text-indigo-400 rounded-full text-[9px] font-black uppercase tracking-widest hover:bg-indigo-500 hover:text-white transition-all border border-indigo-500/20">
                    <Play className="w-3 h-3" /> Preview
                  </button>
                ) : (
                  <button onClick={stopPreview} className="flex items-center gap-2 px-4 py-2 bg-red-500 text-white rounded-full text-[9px] font-black uppercase tracking-widest">
                    <SquareIcon className="w-3 h-3" /> Stop
                  </button>
                )}
                <div className="w-px h-6 bg-white/10 mx-2" />
                <button onClick={() => setShowSettingsCenter(true)} className="p-2 rounded-lg text-slate-500 hover:text-white dark:hover:text-white white-glitters:hover:text-black transition-colors"><Settings className="w-4 h-4" /></button>
              </div>
            </m.header>

            <main className="relative flex-1 flex items-center justify-center overflow-hidden">
              <div id="canvas-viewport" className="w-full h-full flex items-center justify-center bg-[#EAEAEA] dark:bg-[#0a0a0a] white-glitters:bg-[#f5f5f5]">
                <div className={`relative canvas-3d ${isPreviewMode ? 'pointer-events-none' : ''}`}>
                  <Canvas isPanMode={isPanMode} onCanvasReady={(c) => { setCanvas(c); setTimeout(() => centerView(), 100); }} onSelectionChange={setSelectedObject} />
                </div>
              </div>

              <AnimatePresence>
                {selectedObject && !activeTab && !isPreviewMode && (
                  <m.div key="sidebar-right" initial={{ x: 320 }} animate={{ x: 0 }} exit={{ x: 320 }} className="fixed right-8 top-1/2 -translate-y-1/2 w-80 max-h-[85vh] glass-bento z-40">
                    <SidebarRight canvas={canvas} selectedObject={selectedObject} onEditData={(obj) => setEditingChart(obj)} />
                  </m.div>
                )}
                {activeTab && !isPreviewMode && (
                  <m.div key="sidebar-left" initial={{ x: -320 }} animate={{ x: 0 }} exit={{ x: -320 }} className="fixed left-8 top-1/2 -translate-y-1/2 w-80 max-h-[75vh] glass-bento flex flex-col z-40">
                    <SidebarLeft activeTab={activeTab} setActiveTab={setActiveTab} canvas={canvas} onClose={() => setActiveTab(null)} />
                  </m.div>
                )}
              </AnimatePresence>
            </main>

            {!isPreviewMode && (
              <>
                <m.div id="tools-dock" className="fixed bottom-12 left-1/2 -translate-x-1/2 flex items-center gap-2 p-3 glass-bento z-50 rounded-full">
                  {dockItems.map((item) => (
                    <button key={item.id} onClick={() => handleDockClick(item.id)} className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${(activeTab === item.id || (item.id === 'Hand' && isPanMode)) ? 'bg-[#6366F1] text-white shadow-indigo-500/40' : 'text-slate-500 hover:bg-white/10 dark:hover:bg-white/5 white-glitters:hover:bg-black/5'}`}>
                      <item.icon className="w-5 h-5" />
                    </button>
                  ))}
                </m.div>

                {/* Status Bar */}
                <div className="fixed bottom-0 left-0 w-full h-8 bg-black/10 dark:bg-black/40 backdrop-blur-md border-t border-white/5 flex items-center justify-between px-6 z-50">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-[8px] font-bold text-slate-500 uppercase tracking-widest">System Operational</span>
                    </div>
                    <div className="w-px h-3 bg-white/10" />
                    <span className="text-[8px] font-bold text-slate-600 uppercase tracking-widest">Protocol V1.0.4 Active</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <button 
                      onClick={() => setShowSupportDrawer(true)}
                      className="flex items-center gap-2 text-[8px] font-black text-indigo-400 hover:text-indigo-300 uppercase tracking-[0.2em] transition-colors"
                    >
                      <HelpCircle className="w-3 h-3" />
                      Support
                    </button>
                    <div className="w-px h-3 bg-white/10" />
                    <span className="text-[8px] font-bold text-slate-600 uppercase tracking-widest">Auto-Saved 2m ago</span>
                  </div>
                </div>
              </>
            )}

            <AnimatePresence>
              {isExportingVideo && (
                <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[200] bg-black/90 backdrop-blur-2xl flex flex-col items-center justify-center">
                  <div className="relative">
                    <div className="w-24 h-24 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
                    <Video className="w-10 h-10 text-indigo-500 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-pulse" />
                  </div>
                  <h2 className="mt-8 text-2xl font-black heading-font tracking-tight text-white uppercase">Recording Motion Flow</h2>
                </m.div>
              )}
            </AnimatePresence>

            <AnimatePresence>{showSettingsCenter && <SettingsCommandCenter canvas={canvas} onExportVideo={handleExportVideo} onClose={() => setShowSettingsCenter(false)} />}</AnimatePresence>
            <AnimatePresence>{showRebrandGallery && <RebrandGallery onSelect={handleApplyTheme} onClose={() => setShowRebrandGallery(false)} />}</AnimatePresence>
            <AnimatePresence>{showProGuide && <ProGuide onClose={() => setShowProGuide(false)} />}</AnimatePresence>
            <AnimatePresence>{showSupportDrawer && <SupportDrawer isOpen={showSupportDrawer} onClose={() => setShowSupportDrawer(false)} />}</AnimatePresence>
            <AnimatePresence>{editingChart && <DataEditor object={editingChart} onClose={() => setEditingChart(null)} onSave={(newData) => { (editingChart as any).updateChart?.(newData); canvas?.renderAll(); setEditingChart(null); }} />}</AnimatePresence>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default App;