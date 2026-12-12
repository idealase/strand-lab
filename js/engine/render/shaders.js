// Strand shaders. Each instance is one hair, drawn as a camera-facing ribbon,
// positioned by blending four simulated guide strands, then curled, clumped and frizzed.
// Shading is Kajiya-Kay with two shifted specular lobes (Scheuermann 2004).
//
// Substances arrive per guide point in texture components that would otherwise be spare, so the
// common ones cost no extra texture reads: oil in uPos.w, water in uTan.w, film in uNrm.w.
// Foam and protect are in uMatA, read only while one of them is on the hair (uMatOn).
// Each visual response is a weighted sum over channels, done as dot products: uR[n] holds the
// coefficients of response n for water, oil, film and foam, and uRP[n] the one for protect.
// Amounts up to 1 unit drive the first group, the amount above 1 drives the excess group:
//   0 clump  1 settle (frizz)  2 tame (flyaways)  3 relax (puff)
//   4 darken 5 warm  6 gloss  7 sharpen  8 coat (counts as covering bare hair)
//   9 excess clump  10 excess relax  11 excess darken  12 greasy  13 loosen (waves and curls drop under weight)
// No product appears here by name. js/data/substances.js holds the coefficients.

const RESP = /* glsl */ `
uniform vec4 uR[14];
uniform float uRP[14];
uniform float uChScale[5];
uniform bool uMatOn;
uniform bool uAnyMat;   // false while no substance with a visual response is on the hair
float resp(int n, vec4 a, float p) { return dot(uR[n], a) + uRP[n] * p; }
`;

export const VERT = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in uvec4 aGuides;
layout(location=1) in vec4 aWeights;
layout(location=2) in vec2 aOffset;
layout(location=3) in vec4 aRand;   // x tone, y clump phase, z strand jitter, w flyaway (0/1)
layout(location=4) in vec4 aRoot;   // xyz: this strand's root (guide roots are pinned, so it is constant), w: crown shift (0 for most strands)

uniform sampler2D uPos, uTan, uNrm, uMatA;
uniform mat4 uViewProj;
uniform vec3 uEye;
uniform int uSegs, uRSegs;
uniform float uWidth, uLayer, uSpread, uClump, uFrizz, uFly;
uniform float uCurlAmp, uCurlFreq, uWaveAmp, uWaveFreq, uLen, uTime, uPuff, uRagged;
// Partings: up to four vertical lines on the scalp, each an azimuth around the head (0 at the
// back centre) and a half-width in world units. uPartOpen eases from 0 to 1 as they comb open.
uniform int uNPart;
uniform vec2 uPart[4];
uniform float uPartOpen;
float wrapPi(float a) { return a - 6.2831853 * floor((a + 3.14159265) / 6.2831853); }
// Applied to (z, x): turns from +z towards +x by a, matching atan(x, z).
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
${RESP}
uniform float uBare, uSpecExp;
// Surface response, computed per vertex because substances vary only along a strand:
// x albedo multiplier, y warmth, z specular strength multiplier, w primary lobe exponent.
out vec4 vSurf;
out vec3 vT; out vec3 vN; out vec3 vP; out float vAlong; out float vSide; out vec4 vRand; out float vDepth; out float vEnd;

void main() {
  // Render resolution (uRSegs) is decoupled from simulation resolution (uSegs):
  // curls are analytic, so tight patterns get more vertices without more physics.
  int seg = gl_VertexID >> 1;
  float side = float(gl_VertexID & 1) * 2.0 - 1.0;
  // te runs from root to this strand's own tip. Strands differ in length (uRagged), as a real
  // cut does, so the ends finish unevenly instead of in one fading band. t is the position
  // along the guide, used for everything tied to space: shape, curl, clumping, colour.
  float te = float(seg) / float(uRSegs - 1);
  float t = te * (1.0 - uRagged * pow(fract(aRand.x * 13.71 + aRand.z * 7.37), 1.6));
  float gf = t * float(uSegs - 1);
  int i0 = min(int(floor(gf)), uSegs - 2);
  float fi = gf - float(i0);
  vec3 P = vec3(0.0), T = vec3(0.0), N = vec3(0.0); vec4 mA = vec4(0.0); float mB = 0.0;
  for (int k = 0; k < 4; k++) {
    int g = int(aGuides[k]);
    float w = aWeights[k];
    vec4 p = mix(texelFetch(uPos, ivec2(i0, g), 0), texelFetch(uPos, ivec2(i0 + 1, g), 0), fi);
    vec4 tn = mix(texelFetch(uTan, ivec2(i0, g), 0), texelFetch(uTan, ivec2(i0 + 1, g), 0), fi);
    vec4 nm = mix(texelFetch(uNrm, ivec2(i0, g), 0), texelFetch(uNrm, ivec2(i0 + 1, g), 0), fi);
    P += p.xyz * w; T += tn.xyz * w; N += nm.xyz * w;
    // Channel order: water, oil, film, foam, protect.
    mA.xyz += vec3(tn.w, p.w, nm.w) * w;
    if (uMatOn) { vec2 fp = mix(texelFetch(uMatA, ivec2(i0, g), 0).xy, texelFetch(uMatA, ivec2(i0 + 1, g), 0).xy, fi); mA.w += fp.x * w; mB += fp.y * w; }
  }
  mA *= vec4(uChScale[0], uChScale[1], uChScale[2], uChScale[3]); mB *= uChScale[4];

  vec3 R = aRoot.xyz;
  bool parted = uNPart > 0 && uPartOpen > 0.0;
  // The top row of guides starts a little below the crown. Some strands from that row root
  // nearer the crown instead and fan out into the hair, so the top of the head is covered.
  if (aRoot.w > 0.0) P += (vec3(0.0, 1.04, 0.0) - R) * aRoot.w * (1.0 - smoothstep(0.0, 0.28, t));
  T = normalize(T); N = normalize(N - T * dot(N, T)); vec3 B = cross(T, N);
  // Responses: amounts up to 1 unit (m1) and above it (m2), per channel. Unused channels have
  // zero coefficients and add exact zeros. Dry hair skips the block.
  float rClump = 0.0, rSettle = 0.0, rTame = 0.0, rRelax = 0.0, xClump = 0.0, xRelax = 0.0, loosen = 0.0;
  vSurf = vec4(1.0, 0.0, uBare, uSpecExp);
  if (uAnyMat) {
    vec4 m1 = min(mA, 1.0), m2 = max(mA - 1.0, 0.0), m2c = min(m2, 1.0);
    float p1 = min(mB, 1.0), p2 = max(mB - 1.0, 0.0), p2c = min(p2, 1.0);
    rClump = resp(0, m1, p1); rSettle = min(resp(1, m1, p1), 1.0); rTame = min(resp(2, m1, p1), 1.0); rRelax = resp(3, m1, p1);
    xClump = resp(9, m2, p2); xRelax = resp(10, m2c, p2c); loosen = min(resp(13, m1, p1), 0.9);
    float greasy = clamp(resp(12, m2, p2), 0.0, 1.0);
    vSurf.x = max(1.0 - resp(4, m1, p1) - resp(11, m2c, p2c), 0.0);
    vSurf.y = min(resp(5, m1, p1), 1.0);
    // Coatings sharpen the primary lobe. Too much spreads it (greasy).
    // uBare < 1 in the oil step: uncoated hair is shown matte so the gloss reads clearly.
    vSurf.z = (mix(uBare, 1.0, min(resp(8, m1, p1), 1.0)) + resp(6, m1, p1)) * mix(1.0, 0.32, greasy);
    vSurf.w = mix(uSpecExp * (1.0 + resp(7, m1, p1)), 22.0, greasy);
  }

  // Clumping pulls strands onto their clump's centre line towards the tips. Substances clump more.
  float clump = clamp(uClump + rClump + xClump, 0.0, 0.94);
  float r = uSpread * mix(0.1, 1.0, smoothstep(0.02, 0.3, t)) * (1.0 - clump * smoothstep(0.05, 0.9, t));
  vec2 off = aOffset * r;
  vec2 dOff = vec2(0.0);

  // Curl (helix around the guide) and wave (in the side plane), shared per clump.
  float on = smoothstep(0.04, 0.22, t);
  float ph = aRand.y * 6.2831 + aRand.z * 0.5;
  float ka = uLen * uCurlFreq * 6.2831;
  float a = t * ka + ph;
  float amp = uCurlAmp * on * (0.75 + 0.25 * aRand.z) * (1.0 - loosen);
  off += vec2(cos(a), sin(a)) * amp;
  dOff += vec2(-sin(a), cos(a)) * amp * ka;
  float kw = uLen * uWaveFreq * 6.2831;
  float wv = t * kw + ph * 0.35;
  float wamp = uWaveAmp * on * (1.0 - loosen);
  off += vec2(0.25, 1.0) * sin(wv) * wamp;
  dOff += vec2(0.25, 1.0) * cos(wv) * wamp * kw;

  // Frizz and flyaways grow towards the ends. Substances settle them.
  float fr = uFrizz * (1.0 - rSettle);
  float fly = aRand.w * uFly * (1.0 - rTame);
  float n1 = sin(t * 6.3 + aRand.z * 40.0 + uTime * 0.7) * 0.6 + sin(t * 9.7 + aRand.x * 17.0) * 0.4;
  float n2 = sin(t * 5.1 + aRand.x * 33.0 - uTime * 0.5) * 0.6 + sin(t * 8.9 + aRand.z * 11.0) * 0.4;
  off += vec2(n1, n2) * (fr * 0.045 + fly * 0.3) * pow(smoothstep(0.08, 1.0, t), 1.25);
  // Textured hair stands away from the head: a rounder silhouette that substances relax.
  float puff = uPuff * max(1.0 - rRelax - xRelax, 0.0) * smoothstep(0.0, 0.55, t) * (1.0 - 0.35 * smoothstep(0.6, 1.0, t));
  P += N * (off.x + fly * 0.22 * t * t + puff * (0.75 + 0.5 * aOffset.x)) + B * off.y;
  vec3 Tc = normalize(T * uLen + N * dOff.x + B * dOff.y);

  // Partings. Each strand keeps to the side of the line its root is on. Points on the scalp
  // near the line turn around the head's vertical axis until they clear the half-width, and
  // the hair beside the line compresses towards the section, as a comb leaves it. Lengths
  // hanging below the head are left to fall together. Skipped entirely with no partings.
  if (parted) {
    float rootAz = atan(R.x, R.z);
    float onHead = smoothstep(-0.75, -0.2, P.y);
    float turn = 0.0;
    for (int p = 0; p < 4; p++) {
      if (p >= uNPart) break;
      float rxz = max(length(P.xz), 0.3);
      float hw = uPart[p].y / rxz;            // half-width as an angle at this radius
      float range = hw + 0.16;                // how far either side the comb reaches
      float side = wrapPi(rootAz - uPart[p].x) < 0.0 ? -1.0 : 1.0;
      float d = wrapPi(atan(P.x, P.z) + turn - uPart[p].x);
      float ds = max(side * d, 0.0);
      if (ds < range) turn += side * (hw + ds * (range - hw) / range) - d;
    }
    turn *= uPartOpen * onHead;
    // Rotate about the vertical axis. atan(x, z) grows from +z towards +x.
    mat2 m = rot2(turn);
    P.zx = m * P.zx; Tc.zx = m * Tc.zx; N.zx = m * N.zx;
  }

  vec3 V = normalize(uEye - P);
  vec3 S = normalize(cross(Tc, V));
  float w = uWidth * (1.0 - 0.55 * te * te) * (aRand.w > 0.5 ? 0.6 : 1.0) * (uLayer > 0.5 ? 3.4 : 1.0);
  P += S * side * w * 0.5;

  vT = Tc; vN = N; vP = P; vAlong = t; vSide = side; vRand = aRand; vDepth = aOffset.x; vEnd = te;
  gl_Position = uViewProj * vec4(P, 1.0);
}`;

export const FRAG = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec3 vT; in vec3 vN; in vec3 vP; in float vAlong; in float vSide; in vec4 vRand; in float vDepth; in float vEnd;
in vec4 vSurf;
out vec4 frag;
uniform vec3 uEye, uL1, uL1Col, uL2, uL2Col, uAmb, uAlbedo, uTint;
uniform float uSpecStr, uLayer, uRootDark, uTipLight, uExposure;
uniform float uRaggedF;  // 0 with even ends, 1 at ragged 0.2 and above: shortens the end fade

float sinTH(vec3 T, vec3 H) { float d = dot(T, H); return sqrt(max(1.0 - d * d, 0.0)); }

void main() {
  vec3 T = normalize(vT), N = normalize(vN), V = normalize(uEye - vP);
  float tone = vRand.x;

  float lock = fract(vRand.y * 7.31);
  vec3 alb = uAlbedo * (0.8 + 0.36 * tone) * (0.82 + 0.36 * lock);
  alb *= mix(0.5, 1.0, smoothstep(-0.9, 0.7, vDepth)); // strands deeper in the volume sit in shadow
  alb *= mix(uRootDark, 1.0, smoothstep(0.0, 0.3, vAlong));
  alb *= mix(1.0, uTipLight, smoothstep(0.55, 1.0, vAlong));
  alb *= vSurf.x;
  alb = mix(alb, alb * vec3(1.08, 0.98, 0.9), vSurf.y); // warm coatings such as oil read richer
  if (uLayer > 0.5) alb *= 0.36;

  // Volume lighting: hair facing away from the light sits in its own shadow.
  float facing = dot(N, uL1);
  float shade = mix(0.18, 1.0, smoothstep(-0.55, 0.75, facing));
  float kd = mix(0.35, 1.0, sinTH(T, uL1));
  vec3 col = alb * (uL1Col * kd * shade + uAmb);

  // Dual-lobe Kajiya-Kay, with lobe exponent and strength from the substances (vSurf).
  float jit = (tone - 0.5) * 0.1 + (lock - 0.5) * 0.12;
  float e1 = vSurf.w;
  float str = uSpecStr * vSurf.z;
  vec3 H = normalize(uL1 + V);
  float s1 = pow(sinTH(normalize(T + N * (-0.07 + jit)), H), e1);
  float s2 = pow(sinTH(normalize(T + N * (0.11 + jit)), H), e1 * 0.22);
  // Small per-segment variation so highlights break up like real hair. Kept narrow: wider
  // values sparkle as isolated white flecks on dark hair, which reads as dandruff.
  float glint = 0.85 + 0.3 * fract(sin(dot(vec2(floor(vAlong * 40.0), tone * 97.0), vec2(12.9898, 78.233))) * 43758.5453);
  float lit = smoothstep(-0.25, 0.35, facing) * shade * mix(0.6, 1.0, smoothstep(-0.9, 0.7, vDepth));
  vec3 spec = (uL1Col * s1 * 0.6 + uTint * sqrt(uAlbedo) * 0.9 * s2 * glint) * str * lit;

  // Warm rim from behind-above, the "halo" of a salon photograph.
  vec3 H2 = normalize(uL2 + V);
  // Kept to the outline, where the hair turns away from the viewer, so it is a thin halo
  // and not a pale cap across the crown.
  float edge = pow(1.0 - abs(dot(N, V)), 2.0);
  float rim = pow(sinTH(T, H2), 90.0) * smoothstep(-0.2, 0.5, dot(N, uL2) + 0.25) * edge;
  col += (spec + uL2Col * rim * 0.3) * (uLayer > 0.5 ? 0.25 : 1.0);

  col *= mix(1.0, 0.72, smoothstep(-0.5, -4.0, vP.y));
  col *= uExposure;
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));

  float alpha = (1.0 - smoothstep(mix(0.8, 0.9, uRaggedF), 1.0, vEnd) * 0.75) * (1.0 - smoothstep(0.7, 1.0, abs(vSide)) * 0.5);
  frag = vec4(col * alpha, alpha);
}`;

// The head, drawn under the hair only while a parting is open or something is on the scalp.
// It is lit only inside partings: everywhere else it sits in the shadow of the hair.
export const HEAD_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec2 aAzPolar;
uniform mat4 uViewProj;
out vec3 vP; out vec3 vN; out vec2 vAP;
const vec3 HEAD = vec3(0.92, 1.04, 1.0);
void main() {
  vec3 d = vec3(sin(aAzPolar.y) * sin(aAzPolar.x), cos(aAzPolar.y), sin(aAzPolar.y) * cos(aAzPolar.x));
  vP = d * HEAD * 0.994;           // just inside the hair roots, so they never flicker against it
  vN = normalize(d / HEAD);
  vAP = aAzPolar;
  gl_Position = uViewProj * vec4(vP, 1.0);
}`;

export const HEAD_FRAG = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec3 vP; in vec3 vN; in vec2 vAP;
out vec4 frag;
uniform vec3 uEye, uL1, uL1Col, uAmb, uSkin;
uniform float uExposure, uSheen, uMaxPolar;
uniform int uNPart;
uniform vec2 uPart[4];
uniform float uPartOpen;
uniform sampler2D uScalp;   // r fresh, g absorbed, as amount per unit area
float wrapPi(float a) { return a - 6.2831853 * floor((a + 3.14159265) / 6.2831853); }
void main() {
  vec3 N = normalize(vN), V = normalize(uEye - vP), L = normalize(uL1);
  // How exposed this point is: 1 in the middle of an open parting, 0 under the hair.
  float rxz = max(length(vP.xz), 0.3), open = 0.0;
  for (int p = 0; p < 4; p++) {
    if (p >= uNPart) break;
    float d = abs(wrapPi(vAP.x - uPart[p].x)), hw = uPart[p].y / rxz;
    open = max(open, 1.0 - smoothstep(0.35 * hw, 1.05 * hw, d));
  }
  open *= uPartOpen * smoothstep(1.95, 1.6, vAP.y);
  // The head exists on screen only where a parting shows it. Everywhere else the hair is
  // drawn exactly as without a head.
  if (open < 0.02) discard;
  float wrapDiffuse = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = uSkin * (uL1Col * 0.75 * wrapDiffuse + uAmb);
  col *= mix(0.16, 1.0, open);     // the hair's shadow everywhere but the parting

  // Serum: fresh liquid darkens the skin a little and catches a tight highlight; once
  // absorbed it leaves only a faint sheen that fades.
  vec2 s = texture(uScalp, vec2(vAP.x / 6.2831853 + 0.5, vAP.y / uMaxPolar)).rg;
  float f = 1.0 - exp(-s.r * 0.6), a = 1.0 - exp(-s.g * 0.6);
  col *= 1.0 - 0.3 * f;
  vec3 H = normalize(L + V);
  float nh = max(dot(N, H), 0.0), grazing = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  // A liquid film reflects the key light, the room's overhead light (a soft source above the
  // viewer, so a wet line reads from any angle) and, at grazing angles, the bright room.
  vec3 Hc = normalize(normalize(V + vec3(0.0, 1.4, 0.0)) + V);
  float nc = max(dot(N, Hc), 0.0);
  col += (uL1Col * (pow(nh, 60.0) * 1.3 * f + pow(nh, 24.0) * 0.12 * a)
        + vec3(1.0, 0.97, 0.93) * (pow(nc, 50.0) * 0.7 * f + pow(nc, 16.0) * 0.08 * a)
        + vec3(0.9) * grazing * 0.35 * f) * uSheen;

  col *= uExposure;
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  frag = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;
