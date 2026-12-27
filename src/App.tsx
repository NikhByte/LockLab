import { FixPanel } from './components/FixPanel.tsx';
import { LocksPanel } from './components/LocksPanel.tsx';
import { LevelPicker } from './components/LevelPicker.tsx';
import { Playback } from './components/Playback.tsx';
import { RuleBanner } from './components/RuleBanner.tsx';
import { ScenarioPicker } from './components/ScenarioPicker.tsx';
import { ShareButton } from './components/ShareButton.tsx';
import { StoryFeed } from './components/StoryFeed.tsx';
import { ThemeButton } from './components/ThemeButton.tsx';
import { Timeline } from './components/Timeline.tsx';
import { VersionsPanel } from './components/VersionsPanel.tsx';
import { WaitForGraph } from './components/WaitForGraph.tsx';
import { usePlaybackKeys } from './lib/usePlaybackKeys.ts';
import { useSharedLab } from './lib/useSharedLab.ts';
import { useLabStore } from './store/useLabStore.ts';

export default function App({ linkBrokenAtStart }: { linkBrokenAtStart: boolean }) {
  const [linkBroken, dismiss] = useSharedLab(linkBrokenAtStart);
  usePlaybackKeys();
  const scenario = useLabStore((s) => s.scenario);

  return (
    <div className="mx-auto max-w-[1480px] px-4 pb-36 lg:px-6 xl:pb-16">
      <header className="flex items-center justify-between gap-4 py-4">
        <h1 className="text-lg font-semibold tracking-tight">LockLab</h1>
        <div className="flex min-w-0 items-center gap-1">
          <ThemeButton />
          <ShareButton />
        </div>
      </header>
      {linkBroken && (
        <p role="alert" className="mb-4 flex items-center justify-between gap-4 rounded-xl border border-bad bg-surface px-4 py-2 text-sm">
          That link is damaged, so here is the first lab instead.
          <button type="button" onClick={dismiss} className="rounded-md px-2 py-1 font-medium hover:bg-sunken">Got it</button>
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[208px_minmax(0,1fr)] xl:grid-cols-[208px_minmax(0,1fr)_380px]">
        <ScenarioPicker />
        <main className="flex min-w-0 flex-col gap-5">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">{scenario.title}</h2>
            <p className="mt-1 text-muted">{scenario.story}</p>
          </div>
          <LevelPicker />
          <Playback />
          <RuleBanner />
          <Timeline key={`steps-${scenario.id}`} />
          <FixPanel key={`fix-${scenario.id}`} />
        </main>
        <aside className="flex min-w-0 flex-col gap-6 lg:col-start-2 xl:col-start-auto">
          <StoryFeed />
          <LocksPanel />
          <WaitForGraph />
          <VersionsPanel />
        </aside>
      </div>
    </div>
  );
}
