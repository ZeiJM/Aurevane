import type { WorldAtlasCell } from '@/world/types'
import {
  globeAtlasDetailPixels,
  loadGlobeImage,
  readGlobePainting,
  type GlobePainting,
} from './globe-atlas'
import { renderGlobeInWorker } from './globe-render'
import type { GlobeAtlasDetail } from './globe-render.worker'
/** A single full-screen triangle pair renders the atlas or the inside of a panorama. */
export function createSphericalRenderer(
  canvas: HTMLCanvasElement,
  src: string,
  onFailure: () => void,
  resolution = { columns: 32, rows: 16 },
) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false })
  if (!gl) {
    onFailure()
    return null
  }
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader)
      throw new Error('Map shader failed')
    }
    return shader
  }
  let vertex: WebGLShader, fragment: WebGLShader
  try {
    vertex = compile(
      gl.VERTEX_SHADER,
      'attribute vec2 position;varying vec2 uv;void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}',
    )
    fragment = compile(
      gl.FRAGMENT_SHADER,
      `precision highp float;
 varying vec2 uv; uniform sampler2D painting;uniform sampler2D atlas;uniform sampler2D surveyVeil;uniform sampler2D shallowWater;uniform float hasAtlas; uniform vec2 camera;uniform float zoom;uniform float panorama;uniform float grid;uniform float aspect;uniform vec2 resolution;
 const float PI=3.14159265359;
 void main(){
  vec2 p=(uv*2.-1.); vec3 ray;
  if(panorama>.5){ray=normalize(vec3(p.x*aspect/zoom,p.y/zoom,1.));}
  else{
   vec2 globePoint=p;
   if(zoom<1.){globePoint=p/zoom;if(dot(globePoint,globePoint)>1.){gl_FragColor=vec4(0.);return;}}
   else{if(dot(p,p)>1.){gl_FragColor=vec4(0.);return;}globePoint=p/zoom;}
   ray=vec3(globePoint,sqrt(max(0.,1.-dot(globePoint,globePoint))));
  }
  float tilt=camera.y;vec3 turned=vec3(ray.x,ray.y*cos(tilt)+ray.z*sin(tilt),ray.z*cos(tilt)-ray.y*sin(tilt));
  float longitude=atan(turned.x,turned.z)+camera.x;float latitude=asin(clamp(turned.y,-1.,1.));
  vec2 map=vec2(fract(.5+longitude/(2.*PI)),.5-latitude/PI);
  vec3 color=texture2D(painting,map).rgb;
  if(panorama<.5){
   float charted=0.;
   if(hasAtlas>.5){
    vec4 ground=texture2D(atlas,map);
    float land=ground.a;
    charted=land;
    vec2 texel=1./(resolution*16.);
    float shore=max(max(texture2D(atlas,map+vec2(texel.x*5.,0.)).a,texture2D(atlas,map-vec2(texel.x*5.,0.)).a),max(texture2D(atlas,map+vec2(0.,texel.y*5.)).a,texture2D(atlas,map-vec2(0.,texel.y*5.)).a));
    float current=sin(map.x*21.+sin(map.y*13.)*1.6)*cos(map.y*17.-map.x*9.);
    float eddy=sin(map.x*57.+sin(map.y*33.)*2.)*cos(map.y*61.+map.x*19.);
    vec3 ocean=vec3(.043,.129,.188)+vec3(.008,.016,.02)*current+vec3(.002,.004,.005)*eddy;
    ocean=mix(ocean,vec3(.10,.29,.32),shore*(1.-land)*.46);
    vec4 shelf=texture2D(shallowWater,map);
    ocean=mix(ocean,shelf.rgb,shelf.a);
    color=mix(ocean,ground.rgb,land);
   }
   vec4 veil=texture2D(surveyVeil,map);
   float fog=veil.a*(1.-charted)*hasAtlas;
   color=mix(color,veil.rgb,fog);
   vec2 cell=fract(map*resolution);float edge=min(min(cell.x,1.-cell.x),min(cell.y,1.-cell.y));
   float line=(1.-smoothstep(.007,.021,edge))*grid*(.17+.43*charted)*(1.-fog)*.25;
   color=mix(color,vec3(.70,.82,.76),line);
   color*=.78+.22*ray.z;
   float rim=pow(1.-ray.z,4.);color=mix(color,vec3(.35,.57,.62),rim*.48);
  }
  gl_FragColor=vec4(color,1.);
 }`,
    )
  } catch {
    onFailure()
    return null
  }
  const program = gl.createProgram()!
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    onFailure()
    return null
  }
  const buffer = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  )
  gl.useProgram(program)
  const position = gl.getAttribLocation(program, 'position')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
  const texture = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const uniforms = Object.fromEntries(
    [
      'camera',
      'zoom',
      'panorama',
      'grid',
      'aspect',
      'resolution',
      'hasAtlas',
      'atlas',
      'surveyVeil',
      'shallowWater',
      'painting',
    ].map((name) => [name, gl.getUniformLocation(program, name)]),
  )
  gl.uniform1i(uniforms.painting!, 0)
  gl.uniform1i(uniforms.atlas!, 1)
  gl.uniform1i(uniforms.surveyVeil!, 2)
  gl.uniform1i(uniforms.shallowWater!, 3)
  const atlasTexture = gl.createTexture()!
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, atlasTexture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  const veilTexture = gl.createTexture()!
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D, veilTexture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  const oceanTexture = gl.createTexture()!
  gl.activeTexture(gl.TEXTURE3)
  gl.bindTexture(gl.TEXTURE_2D, oceanTexture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  gl.activeTexture(gl.TEXTURE0)
  let veilPainting: GlobePainting | undefined | null = null
  let atlasKey = '',
    hasAtlas = false
  let atlasCells: readonly WorldAtlasCell[] = [],
    painting: GlobePainting | undefined
  let cancelAtlas: (() => void) | undefined
  function uploadDetail(detail: GlobeAtlasDetail) {
    if (disposed) return
    gl!.activeTexture(gl!.TEXTURE1)
    gl!.bindTexture(gl!.TEXTURE_2D, atlasTexture)
    gl!.texImage2D(
      gl!.TEXTURE_2D,
      0,
      gl!.RGBA,
      detail.width,
      detail.height,
      0,
      gl!.RGBA,
      gl!.UNSIGNED_BYTE,
      detail.pixels,
    )
    gl!.activeTexture(gl!.TEXTURE3)
    gl!.bindTexture(gl!.TEXTURE_2D, oceanTexture)
    gl!.texImage2D(
      gl!.TEXTURE_2D,
      0,
      gl!.RGBA,
      detail.ocean.width,
      detail.ocean.height,
      0,
      gl!.RGBA,
      gl!.UNSIGNED_BYTE,
      detail.ocean.pixels,
    )
    if (veilPainting !== painting) {
      const { veil } = detail
      gl!.activeTexture(gl!.TEXTURE2)
      gl!.bindTexture(gl!.TEXTURE_2D, veilTexture)
      gl!.texImage2D(
        gl!.TEXTURE_2D,
        0,
        gl!.RGBA,
        veil.width,
        veil.height,
        0,
        gl!.RGBA,
        gl!.UNSIGNED_BYTE,
        veil.pixels,
      )
      veilPainting = painting
    }
    gl!.activeTexture(gl!.TEXTURE0)
    draw(last)
  }
  function uploadAtlas(cells: readonly WorldAtlasCell[]) {
    cancelAtlas?.()
    const { columns, rows } = resolution
    cancelAtlas = renderGlobeInWorker<GlobeAtlasDetail>(
      { kind: 'atlas', cells, columns, rows, painting },
      uploadDetail,
      () => globeAtlasDetailPixels(cells, columns, rows, painting),
    )
  }
  let loaded = false,
    disposed = false,
    last = { longitude: 0, latitude: 0, zoom: 0.94, panorama: false, grid: true }
  function draw(view: typeof last) {
    last = view
    if (!loaded || disposed) return
    const ratio = Math.min(window.devicePixelRatio || 1, 2),
      width = Math.round(canvas.clientWidth * ratio),
      height = Math.round(canvas.clientHeight * ratio)
    if (!width || !height) return
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    gl!.viewport(0, 0, width, height)
    gl!.useProgram(program)
    gl!.uniform2f(
      uniforms.camera!,
      (view.longitude * Math.PI) / 180,
      (view.latitude * Math.PI) / 180,
    )
    gl!.uniform1f(uniforms.zoom!, view.zoom)
    gl!.uniform1f(uniforms.panorama!, view.panorama ? 1 : 0)
    gl!.uniform1f(uniforms.grid!, view.grid ? 1 : 0)
    gl!.uniform1f(uniforms.aspect!, width / height)
    gl!.uniform2f(uniforms.resolution!, resolution.columns, resolution.rows)
    gl!.uniform1f(uniforms.hasAtlas!, hasAtlas ? 1 : 0)
    gl!.drawArrays(gl!.TRIANGLES, 0, 6)
  }
  let art: HTMLImageElement | null = null
  void loadGlobeImage(src)
    .then((image) => {
      if (disposed) return
      art = image
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art)
      loaded = true
      if (hasAtlas) {
        painting = readGlobePainting(art)
        uploadAtlas(atlasCells)
      }
      draw(last)
    })
    .catch(() => {
      if (!disposed) onFailure()
    })
  const observer = new ResizeObserver(() => draw(last))
  observer.observe(canvas)
  const lost = (event: Event) => {
    event.preventDefault()
    onFailure()
  }
  canvas.addEventListener('webglcontextlost', lost)
  return {
    draw,
    updateAtlas(cells: readonly WorldAtlasCell[]) {
      const key = cells
        .map(
          (c) =>
            `${c.id}:${c.column}:${c.row}:${c.regionId}:${c.charted}:${c.townId ?? ''}:${c.waterTiles ?? ''}`,
        )
        .join('|')
      if (key === atlasKey || disposed) return
      atlasKey = key
      atlasCells = cells
      hasAtlas = true
      // Art load owns the first upload; avoid building a large throwaway
      // untextured globe that cannot be drawn before the image is available.
      if (!loaded || !art) return
      if (!painting) painting = readGlobePainting(art)
      uploadAtlas(cells)
      draw(last)
    },
    dispose() {
      disposed = true
      cancelAtlas?.()
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', lost)
      gl.deleteTexture(texture)
      gl.deleteTexture(atlasTexture)
      gl.deleteTexture(veilTexture)
      gl.deleteTexture(oceanTexture)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vertex)
      gl.deleteShader(fragment)
    },
  }
}
