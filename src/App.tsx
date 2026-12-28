import { useEffect } from 'react';
import { Narrator } from './components/Narrator.tsx';
import { MineRow } from './components/playground/MineRow.tsx';
import { PlaceSwitch } from './components/playground/PlaceSwitch.tsx';
import { StartPicker } from './components/playground/StartPicker.tsx';
import { Rail } from './components/Rail.tsx';
import { ShareButton } from './components/ShareButton.tsx';
import { Stage } from './components/Stage.tsx';
import { StoryPicker } from './components/StoryPicker.tsx';
import { ThemeButton } from './components/ThemeButton.tsx';
import { Track } from './components/Track.tsx';
import { UnderTheHood } from './components/UnderTheHood.tsx';
import { usePlaybackKeys } from './lib/usePlaybackKeys.ts';
import { useSharedLab } from './lib/useSharedLab.ts';
import { useLabStore } from './store/useLabStore.ts';
import { usePlayground } from './store/usePlayground.ts';

export default function App({ linkBrokenAtStart }: { linkBrokenAtStart: boolean }) {
  const [linkBroken, dismiss] = useSharedLab(linkBrokenAtStart);
  usePlaybackKeys();
  const scenario = useLabStore((s) => s.scenario);
  const isOpen = usePlayground((s) => s.isOpen);
  const draft = usePlayground((s) => s.draft);
  const tab = usePlayground((s) => s.tab);
  const picking = isOpen && draft === null;
  useEffect(() => { document.title = `${picking ? 'My playground' : scenario.title} | LockLab`; }, [picking, scenario]);

  // On small screens the maker comes before the picture. The order in the page changes too, so Tab follows the eye.
  const makeFirst = isOpen && tab === 'make';
  const picture = (
    <main key="picture" id="main" tabIndex={-1} className="flex min-w-0 flex-col gap-4 xl:col-start-1 xl:row-start-1">
      <div className="xl:flex xl:flex-wrap xl:items-baseline xl:gap-x-4">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{scenario.title}</h1>
        <p className="mt-0.5 text-balance sm:text-lg">{scenario.story}</p>
      </div>
      <Stage />
      <Narrator />
      <Track />
    </main>
  );
  const rail = <Rail key="rail" mine={isOpen ? draft : null} className="xl:col-start-2 xl:row-start-1" />;

  return (
    <div id="top" className="mx-auto max-w-[130rem] px-4 pb-64 lg:px-6 lg:pb-6 xl:flex xl:min-h-dvh xl:flex-col xl:px-8">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 py-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <a href="#main" className="btn btn-main fixed top-2 left-2 z-30 not-focus:sr-only">Skip to the story</a>
        <div className="flex min-w-0 items-center gap-2.5">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="36" height="36" className="rounded-lg" />
          <p className="min-w-0 leading-tight">
            <span className="block text-lg font-semibold">LockLab</span>
            <span className="block text-sm text-muted max-[23rem]:hidden">Watch data go wrong<span className="max-sm:hidden">, one step at a time</span></span>
          </p>
        </div>
        <PlaceSwitch />
        <div className="flex shrink-0 items-center gap-1 justify-self-end">
          <ThemeButton />
          {!picking && <ShareButton />}
        </div>
      </header>
      {linkBroken && (
        <p role="alert" className="mb-4 flex items-center justify-between gap-4 rounded-xl border border-bad bg-surface px-4 py-2">
          That link is damaged, so here is the first story instead.
          <button type="button" onClick={dismiss} className="btn btn-bare">Got it</button>
        </p>
      )}
      {isOpen ? <MineRow /> : <StoryPicker />}
      {picking ? <StartPicker /> : (
        <div className={`mt-4 grid grid-cols-1 gap-x-6 gap-y-4 xl:flex-1 xl:grid-rows-[1fr_auto] ${isOpen ? 'xl:grid-cols-[minmax(0,1fr)_clamp(20rem,27vw,26rem)]' : 'xl:grid-cols-[minmax(0,1fr)_clamp(18rem,23vw,22rem)]'}`}>
          {makeFirst ? [rail, picture] : [picture, rail]}
          <div className="xl:col-span-full"><UnderTheHood /></div>
        </div>
      )}
    </div>
  );
}
