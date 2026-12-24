/** Attachments a surface keeps: one to read while the other is written. */
const ATTACHMENTS: number = 2;

/** A picture that is repeatedly redrawn from itself, as a pair of attachments that take turns. */
export class FeedbackSurface {
  private readonly gl: WebGLRenderingContext;
  private readonly textures: (WebGLTexture | null)[] = new Array<WebGLTexture | null>(ATTACHMENTS).fill(null);
  private readonly buffers: (WebGLFramebuffer | null)[] = new Array<WebGLFramebuffer | null>(ATTACHMENTS).fill(null);

  /** Index of the attachment holding the current picture. */
  private front: number = 0;

  public constructor(gl: WebGLRenderingContext) {
    this.gl = gl;
  }

  /** Whether the attachments exist. */
  public get isReady(): boolean {
    return this.textures[0] !== null;
  }

  /** The current picture, to read from. */
  public get texture(): WebGLTexture | null {
    return this.textures[this.front];
  }

  /** The current picture, to draw onto. */
  public get frontBuffer(): WebGLFramebuffer | null {
    return this.buffers[this.front];
  }

  /** Where the next picture is written. */
  public get backBuffer(): WebGLFramebuffer | null {
    return this.buffers[1 - this.front];
  }

  /** Makes the picture just written the current one. */
  public swap(): void {
    this.front = 1 - this.front;
  }

  /** Replaces both attachments with black ones of the given size. */
  public resize(width: number, height: number): void {
    const gl: WebGLRenderingContext = this.gl;
    this.release();

    for (let i: number = 0; i < ATTACHMENTS; i++) {
      const texture: WebGLTexture | null = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      // Linear sampling is what keeps the warp smooth instead of blocky; the
      // bounds test in the shader is then the only edge rule that applies.
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const buffer: WebGLFramebuffer | null = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);

      this.textures[i] = texture;
      this.buffers[i] = buffer;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Frees both attachments. */
  public release(): void {
    const gl: WebGLRenderingContext = this.gl;
    for (let i: number = 0; i < ATTACHMENTS; i++) {
      if (this.textures[i]) gl.deleteTexture(this.textures[i]);
      if (this.buffers[i]) gl.deleteFramebuffer(this.buffers[i]);
      this.textures[i] = null;
      this.buffers[i] = null;
    }
  }
}
