import { LevelPicker } from './components/LevelPicker.tsx';
import { Playback } from './components/Playback.tsx';
import { ScenarioPicker } from './components/ScenarioPicker.tsx';
import { Timeline } from './components/Timeline.tsx';
import { useLabStore } from './store/useLabStore.ts';

export default function App() {
  const scenario = useLabStore((s) => s.scenario);

  return (
    <div className="mx-auto max-w-[1480px] px-4 pb-16 lg:px-6">
      <header className="flex items-center justify-between gap-4 py-4">
        <h1 className="text-lg font-semibold tracking-tight">LockLab</h1>
      </header>
      <div className="grid gap-6 lg:grid-cols-[208px_minmax(0,1fr)]">
        <ScenarioPicker />
        <main className="flex min-w-0 flex-col gap-5">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">{scenario.title}</h2>
            <p className="mt-1 text-muted">{scenario.story}</p>
          </div>
          <LevelPicker />
          <Playback />
          <Timeline />
        </main>
      </div>
    </div>
  );
}
