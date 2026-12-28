import { Composition } from 'remotion';
import { Film, ShortFilm } from './Film';
import './fonts';

export function Root() {
  return (
    <>
      <Composition id="ReadmeDemo" component={Film} width={1920} height={1080} fps={30} durationInFrames={2415} />
      <Composition id="SocialDemo" component={Film} width={1080} height={1920} fps={30} durationInFrames={2415} />
      <Composition id="ReadmeGif" component={ShortFilm} width={1920} height={1080} fps={30} durationInFrames={450} />
    </>
  );
}
