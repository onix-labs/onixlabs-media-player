import {CanvasFakes, installCanvasFakes} from '../visualization-test-fakes.group1';
import {FeedbackSurface} from './feedback-surface';

describe('FeedbackSurface', (): void => {
  let fakes: CanvasFakes;
  let surface: FeedbackSurface;

  beforeEach((): void => {
    fakes = installCanvasFakes();
    surface = new FeedbackSurface(fakes.webgl as unknown as WebGLRenderingContext);
  });

  afterEach((): void => {
    fakes.restore();
  });

  it('has nothing to draw on until it is sized', (): void => {
    expect(surface.isReady).toBe(false);

    surface.resize(64, 32);

    expect(surface.isReady).toBe(true);
  });

  it('takes turns between its attachments', (): void => {
    surface.resize(64, 32);
    const front: WebGLFramebuffer | null = surface.frontBuffer;
    const back: WebGLFramebuffer | null = surface.backBuffer;
    const texture: WebGLTexture | null = surface.texture;

    surface.swap();

    expect(surface.frontBuffer).toBe(back);
    expect(surface.backBuffer).toBe(front);
    expect(surface.texture).not.toBe(texture);
  });

  it('frees the old attachments when resized', (): void => {
    surface.resize(64, 32);

    surface.resize(128, 64);

    expect(fakes.webgl.callsTo('deleteTexture')).toHaveLength(2);
    expect(fakes.webgl.callsTo('deleteFramebuffer')).toHaveLength(2);
  });

  it('is not ready once released', (): void => {
    surface.resize(64, 32);

    surface.release();

    expect(surface.isReady).toBe(false);
  });
});
