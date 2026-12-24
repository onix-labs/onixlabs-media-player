/**
 * Compiles a single shader stage.
 *
 * @param gl - The context to compile it in
 * @param type - gl.VERTEX_SHADER or gl.FRAGMENT_SHADER
 * @param source - Shader source
 * @returns The compiled shader
 * @throws Error if compilation fails
 */
function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader: WebGLShader | null = gl.createShader(type);
  if (!shader) throw new Error('Failed to create WebGL shader');

  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log: string | null = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Failed to compile shader: ${log ?? 'unknown error'}`);
  }
  return shader;
}

/**
 * Compiles and links a shader program.
 *
 * @param gl - The context to create it in
 * @param vertexSource - Vertex shader source
 * @param fragmentSource - Fragment shader source
 * @returns The linked program
 * @throws Error if compilation or linking fails
 */
export function linkProgram(gl: WebGLRenderingContext, vertexSource: string, fragmentSource: string): WebGLProgram {
  const program: WebGLProgram | null = gl.createProgram();
  if (!program) throw new Error('Failed to create WebGL program');

  const vertex: WebGLShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment: WebGLShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log: string | null = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`Failed to link WebGL program: ${log ?? 'unknown error'}`);
  }
  return program;
}
