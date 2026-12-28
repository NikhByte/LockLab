import { springTiming, TransitionSeries, type TransitionPresentation, type TransitionPresentationComponentProps } from '@remotion/transitions';
import { slide } from '@remotion/transitions/slide';
import { AbsoluteFill, interpolate, Sequence, useVideoConfig } from 'remotion';
import { dark, light } from './look';
import { EveryTiming, Protection, SmarterSteps, Stuck, TwoDatabases } from './scenes/fix';
import { Blocks, FindsTheFix, Lists, OwnCase, PeopleAndData, Rule } from './scenes/make';
import { Everywhere, RealDatabases, ShareAndExport, TryIt, UnderTheHood } from './scenes/take';
import { AnyMoment, EveryStep, Hook, Meet, PlainWords, SixStories } from './scenes/watch';

// One scene leaves before the next one comes, so two texts are never on screen together.
function Handover({ children, presentationDirection, presentationProgress: p }: TransitionPresentationComponentProps<Record<string, never>>) {
  const entering = presentationDirection === 'entering', clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
  return (
    <AbsoluteFill style={{ opacity: entering ? interpolate(p, [0.35, 0.8], [0, 1], clamp) : interpolate(p, [0, 0.42], [1, 0], clamp), translate: entering ? '0px 0px' : `0px ${interpolate(p, [0, 0.6], [0, -50], clamp)}px` }}>{children}</AbsoluteFill>
  );
}
const handover: TransitionPresentation<Record<string, never>> = { component: Handover, props: {} };

// Inside a chapter the scenes hand over quietly, a new chapter pushes the old one away.
// Every scene lasts as long as it is on screen alone, plus the 12 frames it shares with the next one.
const soft = { presentation: handover, timing: springTiming({ config: { damping: 200 }, durationInFrames: 12 }) };
const useChapter = () => {
  const { width, height } = useVideoConfig();
  return { presentation: slide({ direction: height > width ? 'from-bottom' : 'from-right' }), timing: springTiming({ config: { damping: 200 }, durationInFrames: 12 }) };
};

export function Film() {
  const { fps } = useVideoConfig(), chapter = useChapter();
  return (
    <AbsoluteFill style={{ background: light.bg }}>
    {/* the last two scenes are dark, so what is behind them has to be dark as well */}
    <Sequence name="Night" from={75 * fps}><AbsoluteFill style={{ background: dark.bg }} /></Sequence>
    <TransitionSeries>
      <TransitionSeries.Sequence name="1 Two ATMs" durationInFrames={3 * fps + 12}><Hook /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...chapter} />
      <TransitionSeries.Sequence name="2 Meet LockLab" durationInFrames={3 * fps + 12}><Meet /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="3 Every step" durationInFrames={4 * fps + 12}><EveryStep /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="4 Plain words" durationInFrames={3 * fps + 12}><PlainWords /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="5 Any moment" durationInFrames={3 * fps + 12}><AnyMoment /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="6 Six stories" durationInFrames={4 * fps + 12}><SixStories /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...chapter} />
      <TransitionSeries.Sequence name="7 Every timing" durationInFrames={4 * fps + 12}><EveryTiming /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...chapter} />
      <TransitionSeries.Sequence name="8 Protection" durationInFrames={4 * fps + 12}><Protection /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="9 Smarter steps" durationInFrames={3.5 * fps + 12}><SmarterSteps /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="10 Deadlock" durationInFrames={3.5 * fps + 12}><Stuck /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="11 PostgreSQL or MySQL" durationInFrames={4 * fps + 12}><TwoDatabases /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...chapter} />
      <TransitionSeries.Sequence name="12 Your own case" durationInFrames={3.5 * fps + 12}><OwnCase /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="13 People and data" durationInFrames={4 * fps + 12}><PeopleAndData /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="14 Steps like blocks" durationInFrames={4 * fps + 12}><Blocks /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="15 The rule" durationInFrames={3.5 * fps + 12}><Rule /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="16 The fix" durationInFrames={4 * fps + 12}><FindsTheFix /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="17 Lists" durationInFrames={4.5 * fps + 12}><Lists /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...chapter} />
      <TransitionSeries.Sequence name="18 Under the hood" durationInFrames={4 * fps + 12}><UnderTheHood /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="19 Share and export" durationInFrames={3.5 * fps + 12}><ShareAndExport /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...soft} />
      <TransitionSeries.Sequence name="20 Everywhere" durationInFrames={3.5 * fps + 12}><Everywhere /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...chapter} />
      <TransitionSeries.Sequence name="21 Real databases" durationInFrames={4 * fps + 12}><RealDatabases /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...chapter} />
      <TransitionSeries.Sequence name="22 Try it" durationInFrames={3 * fps}><TryIt /></TransitionSeries.Sequence>
    </TransitionSeries></AbsoluteFill>
  );
}

// The four scenes that explain it fastest, short enough to loop in the README.
export function ShortFilm() {
  const { fps } = useVideoConfig(), chapter = useChapter();
  return (
    <AbsoluteFill style={{ background: light.bg }}><TransitionSeries>
      <TransitionSeries.Sequence name="1 Two ATMs" durationInFrames={3 * fps + 12}><Hook /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...chapter} />
      <TransitionSeries.Sequence name="3 Every step" durationInFrames={4 * fps + 12}><EveryStep /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...chapter} />
      <TransitionSeries.Sequence name="7 Every timing" durationInFrames={4 * fps + 12}><EveryTiming /></TransitionSeries.Sequence>
      <TransitionSeries.Transition {...chapter} />
      <TransitionSeries.Sequence name="8 Protection" durationInFrames={4 * fps}><Protection /></TransitionSeries.Sequence>
    </TransitionSeries></AbsoluteFill>
  );
}
