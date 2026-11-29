import React, { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Mic, Undo, Layers, ChevronLeft, FolderOpen } from 'lucide-react';

export default function StudioWelcome({
  hasAutosave,
  handleStartBlank,
  handleLoadAutosave,
  handleLoadDemo,
  handleSessionImport,
  recoveryPanel,
  navigate
}) {
  const backupInputRef = useRef(null);
  return (
    <div className="studio-mobile-welcome relative flex min-h-screen min-h-[100dvh] flex-1 flex-col items-center justify-center overflow-y-auto bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] sm:p-8">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(var(--primary),0.15)_0%,transparent_70%)] pointer-events-none" />
      <div className="studio-mobile-welcome-card ui-surface z-10 flex w-full max-w-lg flex-col items-center rounded-3xl border border-border/80 bg-card/80 p-5 shadow-2xl backdrop-blur-xl sm:p-8">
        <div className="studio-mobile-welcome-icon mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 ring-1 ring-primary/20 shadow-lg shadow-primary/10 sm:mb-6">
          <Mic className="w-8 h-8 text-primary" />
        </div>
        <h1 className="mb-2 text-center text-2xl font-heading font-bold tracking-tight sm:text-3xl">Welcome to Studio</h1>
        <p className="studio-mobile-welcome-description mb-7 max-w-sm text-center text-sm leading-relaxed text-muted-foreground sm:mb-8">Your new session includes a ready-to-record vocal track. Tap Record to capture your voice. Open saved sessions on a PC for the full mixing and editing workspace.</p>
        
        {recoveryPanel && <div className="w-full mb-3">{recoveryPanel}</div>}
        <div className="studio-mobile-welcome-actions flex flex-col gap-3 w-full">
          <Button onClick={handleStartBlank} className="ui-hover min-h-14 w-full justify-start rounded-xl text-base font-semibold shadow-lg shadow-primary/15" variant="default">
            <Mic className="w-5 h-5 mr-3" /> Start Recording
          </Button>
          
          {hasAutosave && <Button onClick={handleLoadAutosave} className="ui-hover min-h-14 w-full justify-start rounded-xl text-base font-medium disabled:opacity-50" variant="outline">
            <Undo className="w-5 h-5 mr-3" /> Pick Up Where I Left Off
          </Button>}
          
          <Button onClick={() => navigate('/projects-summary')} className="ui-hover min-h-14 w-full justify-start rounded-xl text-base font-semibold border-primary/40 text-primary" variant="outline">
            <FolderOpen className="w-5 h-5 mr-3" /> Browse My Studio Sessions
          </Button>

          <input ref={backupInputRef} type="file" className="hidden" accept=".zip,.nalistudio.zip" onChange={handleSessionImport} aria-label="Choose Studio backup to restore" />
          <Button onClick={() => backupInputRef.current?.click()} className="ui-hover min-h-14 w-full justify-start rounded-xl text-base font-medium" variant="outline">
            <FolderOpen className="w-5 h-5 mr-3" /> Restore Backup from Device
          </Button>

          <Button onClick={handleLoadDemo} className="ui-hover min-h-14 w-full justify-start rounded-xl text-base font-medium" variant="secondary">
            <Layers className="w-5 h-5 mr-3" /> Load Demo Project
          </Button>
          
          <div className="mt-4 pt-4 border-t border-border w-full flex justify-center">
             <Button variant="ghost" onClick={() => navigate('/')} className="ui-hover min-h-11 rounded-xl text-muted-foreground hover:text-foreground">
               <ChevronLeft className="w-4 h-4 mr-2" /> Back to Dashboard
             </Button>
          </div>
        </div>
      </div>
    </div>
  );
}