import React from 'react'; import { registerRoot, Composition } from 'remotion'; import { Film, W, H, FPS, LONG } from './film.jsx';
registerRoot(() => <Composition id="ar" component={Film} width={W} height={H} fps={FPS} durationInFrames={LONG} />);
