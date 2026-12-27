import { useEffect } from 'react';
import { Deck } from './components/Deck.tsx';
import { FixPanel } from './components/FixPanel.tsx';
import { LocksPanel } from './components/LocksPanel.tsx';
import { LevelPicker } from './components/LevelPicker.tsx';
import { ScenarioPicker } from './components/ScenarioPicker.tsx';
import { ShareButton } from './components/ShareButton.tsx';
import { StoryFeed } from './components/StoryFeed.tsx';
import { ThemeButton } from './components/ThemeButton.tsx';
import { Timeline } from './components/Timeline.tsx';
import { VersionsPanel } from './components/VersionsPanel.tsx';
import { ViewTabs } from './components/ViewTabs.tsx';
import { WaitForGraph } from './components/WaitForGraph.tsx';
import { usePlaybackKeys } from './lib/usePlaybackKeys.ts';
import { showView, type View } from './lib/showView.ts';
import { useSharedLab } from './lib/useSharedLab.ts';
import { useLabStore } from './store/useLabStore.ts';

export default function App({ linkBrokenAtStart }: { linkBrokenAtStart: boolean }) {
  const [linkBroken, dismiss] = useSharedLab(linkBrokenAtStart);
  usePlaybackKeys();
  const scenario = useLabStore((s) => s.scenario);
  useEffect(() => { document.title = `${scenario.title} | LockLab`; }, [scenario]);
  const view = useLabStore((s) => s.view);
  const only = (name: View) => (view === name ? 'min-w-0' : 'min-w-0 max-lg:hidden');

  return (
    <div className="mx-auto max-w-[1480px] px-4 pb-72 lg:px-6 lg:pb-16">
      <header className="flex items-center justify-between gap-4 py-4">
        <a href="#steps" onClick={(e) => { e.preventDefault(); showView('steps'); document.getElementById('steps')?.focus(); }}
          className="btn btn-main fixed top-2 left-2 z-30 not-focus:sr-only">Skip to the steps</a>
        <div className="flex min-w-0 items-center gap-2.5">
          <img src="/favicon.svg" alt="" width="36" height="36" className="rounded-lg" />
          <p className="min-w-0 leading-tight">
            <span className="block text-lg font-semibold tracking-tight">LockLab</span>
            <span className="block text-sm text-muted max-[23rem]:hidden">Watch database bugs<span className="max-sm:hidden"> happen, step by step</span></span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ThemeButton />
          <ShareButton />
        </div>
      </header>
      {linkBroken && (
        <p role="alert" className="mb-4 flex items-center justify-between gap-4 rounded-xl border border-bad bg-surface px-4 py-2 text-sm">
          That link is damaged, so here is the first lab instead.
          <button type="button" onClick={dismiss} className="btn btn-bare">Got it</button>
        </p>
      )}
      <div className="grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[222px_minmax(0,1fr)_340px]">
        <ScenarioPicker />
        <main className="min-w-0 max-lg:contents lg:flex lg:flex-col lg:gap-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{scenario.title}</h1>
            <p className="mt-1">{scenario.story}</p>
          </div>
          <LevelPicker />
          <Deck />
          <ViewTabs />
          <div id="steps" tabIndex={-1} className={`scroll-mt-14 lg:scroll-mt-48 ${only('steps')}`}><Timeline key={scenario.id} /></div>
          <div id="fix" className={`scroll-mt-14 lg:mt-6 lg:scroll-mt-48 ${only('fix')}`}><FixPanel key={scenario.id} /></div>
        </main>
        <aside id="inside" aria-label="Inside the database"
          className={`flex scroll-mt-14 flex-col gap-6 lg:sticky lg:top-2 lg:-mx-1 lg:max-h-[calc(100dvh-1rem)] lg:self-start lg:overflow-y-auto lg:px-1 lg:pb-4 ${only('inside')}`}>
          <WaitForGraph />
          <LocksPanel />
          <VersionsPanel />
          <StoryFeed />
        </aside>
      </div>
    </div>
  );
}
