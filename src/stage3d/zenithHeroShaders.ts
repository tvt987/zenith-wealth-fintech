import * as THREE from 'three';

/**
 * 1. MarkowitzSurfaceGLSL
 * Height-mapped Zurich Honed-Travertine -> Alpine Emerald topographic relief with
 * fwidth-smoothed Brushed Champagne-Gold iso-Sharpe contour lines, Schlick Fresnel sheen,
 * procedural vein micro-roughness (capped normalScale <= 0.22), Stress Drawdown isotherms,
 * and interactive architectural Cutaway slicing.
 */
export function createMarkowitzSurfaceMaterial(options: {
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uNightFactor: { value: 0 },
      uCutawayActive: { value: 0 },
      uCutawayZ: { value: 0.22 },
      uStressIntensity: { value: 0 },
      uLightDir: { value: new THREE.Vector3(0.55, 0.78, 0.42).normalize() },
      uNormalMap: { value: options.normalMap },
      uRoughnessMap: { value: options.roughnessMap },
      uNormalScale: { value: 0.20 },
    },
    vertexShader: /* glsl */ `
      attribute float aSharpe;
      attribute float aStress;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vPlanarUv;
      varying float vSharpe;
      varying float vStress;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        // Rule 2: Planar world-space UV projection (>= 0.5 tiling, zero zebra stretching)
        vPlanarUv = wp.xz * 0.52 + vec2(0.5);
        vSharpe = aSharpe;
        vStress = aStress;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uNightFactor;
      uniform float uCutawayActive;
      uniform float uCutawayZ;
      uniform float uStressIntensity;
      uniform vec3 uLightDir;
      uniform sampler2D uNormalMap;
      uniform sampler2D uRoughnessMap;
      uniform float uNormalScale;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vPlanarUv;
      varying float vSharpe;
      varying float vStress;

      void main() {
        if (uCutawayActive > 0.5 && vWorldPos.z > uCutawayZ) {
          discard;
        }

        vec3 nSample = texture2D(uNormalMap, vPlanarUv).xyz * 2.0 - 1.0;
        float rough = mix(0.32, 0.62, texture2D(uRoughnessMap, vPlanarUv).r);
        vec3 N = normalize(vWorldNormal + vec3(nSample.x, 0.0, nSample.y) * uNormalScale);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);

        // Travertine -> Sage -> Bahnhofstrasse Deep Emerald elevation ramp
        float elev = clamp((vWorldPos.y + 1.05) / 2.85, 0.0, 1.0);
        vec3 dayTravertine = vec3(0.945, 0.929, 0.892);
        vec3 nightObsidian = vec3(0.082, 0.125, 0.114);
        vec3 lowBase = mix(dayTravertine, nightObsidian, uNightFactor);

        vec3 midSage = mix(vec3(0.145, 0.455, 0.341), vec3(0.118, 0.395, 0.298), uNightFactor);
        vec3 highEmerald = vec3(0.059, 0.318, 0.196); // #0F5132
        vec3 goldChampagne = vec3(0.784, 0.635, 0.325); // #C8A253
        vec3 crimsonStress = vec3(0.710, 0.145, 0.240);

        vec3 baseCol = elev < 0.42
          ? mix(lowBase, midSage, smoothstep(0.04, 0.42, elev))
          : mix(midSage, highEmerald, smoothstep(0.42, 0.88, elev));

        // Crown high-Sharpe ridge in satin champagne gold
        float sharpeCrown = smoothstep(0.54, 0.92, vSharpe) * (1.0 - vStress * 0.65);
        baseCol = mix(baseCol, goldChampagne, sharpeCrown * 0.46);

        // Stress Drawdown crimson heat isotherms
        float stressMask = clamp(vStress * (0.45 + 0.55 * uStressIntensity), 0.0, 0.88);
        baseCol = mix(baseCol, crimsonStress, stressMask);

        // Crisp anti-aliased iso-Sharpe & iso-elevation contour lines
        float isoCoord = vSharpe * 9.0 + vWorldPos.y * 2.4;
        float distLine = abs(fract(isoCoord) - 0.5);
        float fw = max(fwidth(isoCoord), 0.008);
        float contour = 1.0 - smoothstep(0.0, fw * 1.45, distLine);

        float majorCoord = vSharpe * 3.0;
        float majorDist = abs(fract(majorCoord) - 0.5);
        float majorFw = max(fwidth(majorCoord), 0.005);
        float majorContour = 1.0 - smoothstep(0.0, majorFw * 1.8, majorDist);

        vec3 contourTint = mix(goldChampagne, vec3(0.96, 0.84, 0.56), majorContour * 0.6);
        baseCol = mix(baseCol, contourTint, clamp(contour * 0.36 + majorContour * 0.48, 0.0, 0.78));

        // Cutaway glowing brass-emerald edge bevel near slice plane
        if (uCutawayActive > 0.5) {
          float sliceEdge = 1.0 - smoothstep(0.0, 0.14, abs(vWorldPos.z - uCutawayZ));
          baseCol = mix(baseCol, vec3(0.92, 0.78, 0.44), sliceEdge * 0.82);
        }

        // Studio softbox lighting + Schlick Fresnel rim + GGX-like specular lobe
        float ndl = max(dot(N, L), 0.0);
        float hemi = 0.52 + 0.48 * N.y;
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), mix(42.0, 14.0, rough)) * (1.0 - rough * 0.55);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);

        vec3 ambientLight = mix(vec3(0.76, 0.74, 0.70), vec3(0.26, 0.34, 0.31), uNightFactor) * hemi;
        vec3 keyLight = mix(vec3(1.02, 0.98, 0.91), vec3(0.85, 0.78, 0.62), uNightFactor) * ndl * 0.78;
        vec3 rimGlow = mix(goldChampagne * 0.35, vec3(0.22, 0.72, 0.52) * 0.45, uNightFactor) * fresnel;

        vec3 lit = baseCol * (ambientLight + keyLight) + goldChampagne * spec * 0.38 + rimGlow;

        gl_FragColor = vec4(lit, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.userData.tvtCustomShader = 'MarkowitzSurfaceGLSL';
  return mat;
}

/**
 * 2. TravertinePlinthGLSL
 * Warm Zurich Bahnhofstrasse architectural stone micro-grain with recessed brass coordinate
 * grid inlays and soft studio contact-shadow AO vignette beneath the monolith & 5 asset orbs.
 */
export function createTravertinePlinthMaterial(options: {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}): THREE.ShaderMaterial {
  const orbCenters = [
    new THREE.Vector2(-2.2, 1.2),
    new THREE.Vector2(0.4, -0.4),
    new THREE.Vector2(3.1, -2.4),
    new THREE.Vector2(-3.6, 1.8),
    new THREE.Vector2(-4.4, 2.5),
  ];
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uNightFactor: { value: 0 },
      uLightDir: { value: new THREE.Vector3(0.55, 0.78, 0.42).normalize() },
      uMap: { value: options.map },
      uNormalMap: { value: options.normalMap },
      uRoughnessMap: { value: options.roughnessMap },
      uOrbXZ: { value: orbCenters },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUvBox;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vUvBox = uv;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNightFactor;
      uniform vec3 uLightDir;
      uniform sampler2D uMap;
      uniform sampler2D uNormalMap;
      uniform sampler2D uRoughnessMap;
      uniform vec2 uOrbXZ[5];

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUvBox;

      void main() {
        vec3 texAlbedo = texture2D(uMap, vUvBox * 1.4).rgb;
        vec3 nSample = texture2D(uNormalMap, vUvBox * 1.4).xyz * 2.0 - 1.0;
        float rough = texture2D(uRoughnessMap, vUvBox * 1.4).r;

        vec3 N = normalize(vWorldNormal + nSample * 0.18);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);

        vec3 dayStone = mix(vec3(0.952, 0.938, 0.904), texAlbedo, 0.55);
        vec3 nightStone = mix(vec3(0.065, 0.098, 0.090), texAlbedo * 0.18, 0.5);
        vec3 col = mix(dayStone, nightStone, uNightFactor);

        // Top plinth brass coordinate inlay ticks
        if (vWorldNormal.y > 0.85) {
          float gx = abs(fract(vWorldPos.x * 0.5 + 0.5) - 0.5);
          float gz = abs(fract(vWorldPos.z * 0.5 + 0.5) - 0.5);
          float lineMask = max(
            1.0 - smoothstep(0.0, 0.012, gx),
            1.0 - smoothstep(0.0, 0.012, gz)
          );
          float insideDeck = step(abs(vWorldPos.x), 5.65) * step(abs(vWorldPos.z), 4.65);
          vec3 brass = vec3(0.784, 0.635, 0.325);
          col = mix(col, brass, lineMask * insideDeck * (0.22 + 0.18 * uNightFactor));
        }

        // Rule 4 soft studio contact-shadow AO vignette beneath monolith & 5 asset pedestals
        vec2 boxDist = max(abs(vWorldPos.xz) - vec2(4.95, 3.95), 0.0);
        float monolithAo = 1.0 - 0.24 * exp(-dot(boxDist, boxDist) * 1.6);

        float orbAo = 1.0;
        for (int i = 0; i < 5; i++) {
          float d2 = dot(vWorldPos.xz - uOrbXZ[i], vWorldPos.xz - uOrbXZ[i]);
          orbAo *= 1.0 - 0.14 * exp(-d2 * 2.4);
        }

        float ndl = max(dot(N, L), 0.0);
        float hemi = 0.58 + 0.42 * N.y;
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 28.0) * (1.0 - rough * 0.65);

        vec3 lightSum = mix(vec3(0.74, 0.72, 0.69), vec3(0.25, 0.32, 0.29), uNightFactor) * hemi
                      + mix(vec3(0.92, 0.89, 0.83), vec3(0.76, 0.66, 0.46), uNightFactor) * ndl * 0.62;
        vec3 lit = col * lightSum * monolithAo * orbAo + vec3(0.84, 0.72, 0.46) * spec * 0.22;

        gl_FragColor = vec4(lit, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.userData.tvtCustomShader = 'TravertinePlinthGLSL';
  return mat;
}

/**
 * 3. MonteCarloFanGLSL
 * Animated gold-to-emerald probability density shimmer flowing chronologically
 * along the 200 seeded GBM paths and quantile ribbons (P10 copper-amber, P50 gold, P90 emerald).
 */
export function createMonteCarloFanMaterial(options: {
  isRibbonSheet?: boolean;
} = {}): THREE.ShaderMaterial {
  const isSheet = options.isRibbonSheet ?? false;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uFocusBoost: { value: 0.0 },
      uNightFactor: { value: 0.0 },
      uBaseOpacity: { value: isSheet ? 0.24 : 0.44 },
    },
    vertexShader: /* glsl */ `
      attribute float aHorizonT;
      attribute float aQuantile;

      varying float vHorizonT;
      varying float vQuantile;

      void main() {
        vHorizonT = aHorizonT;
        vQuantile = aQuantile;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uFocusBoost;
      uniform float uNightFactor;
      uniform float uBaseOpacity;

      varying float vHorizonT;
      varying float vQuantile;

      void main() {
        vec3 p10Amber = vec3(0.745, 0.455, 0.205);
        vec3 p50Gold  = vec3(0.825, 0.665, 0.310);
        vec3 p90Emer  = vec3(0.065, 0.545, 0.345);

        vec3 qCol = vQuantile < 0.5
          ? mix(p10Amber, p50Gold, vQuantile * 2.0)
          : mix(p50Gold, p90Emer, (vQuantile - 0.5) * 2.0);

        // Chronological forward-sweeping probability wave along 20-year horizon
        float wave = 0.5 + 0.5 * sin(vHorizonT * 14.0 - uTime * 2.4 + vQuantile * 3.1);
        float frontPulse = exp(-pow(fract(vHorizonT - uTime * 0.18) - 0.18, 2.0) * 28.0);

        // Emphasize median P50 & outer P10/P90 bounds cleanly
        float centerDist = abs(vQuantile - 0.5);
        float stratAlpha = 1.0 - centerDist * 0.45;
        float horizonFade = smoothstep(0.0, 0.08, vHorizonT) * (0.72 + 0.28 * vHorizonT);

        vec3 finalCol = qCol * (0.88 + 0.26 * wave + 0.45 * frontPulse + 0.22 * uNightFactor);
        float alpha = clamp(
          uBaseOpacity * (1.0 + uFocusBoost * 0.65) * stratAlpha * horizonFade * (0.78 + 0.35 * frontPulse),
          0.05,
          0.92
        );

        gl_FragColor = vec4(finalCol, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.userData.tvtCustomShader = 'MonteCarloFanGLSL';
  return mat;
}

/**
 * 4. CovarianceFilamentGLSL
 * Golden covariance filaments & directional Buy/Sell Rebalance Impulse Arcs
 * linking the 5 Faceted Asset-Class Orbs.
 */
export function createCovarianceFilamentMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uRebalanceImpulse: { value: 0 },
      uStressMode: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aArcT;
      attribute float aFlowSign;

      varying float vArcT;
      varying float vFlowSign;

      void main() {
        vArcT = aArcT;
        vFlowSign = aFlowSign;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uRebalanceImpulse;
      uniform float uStressMode;

      varying float vArcT;
      varying float vFlowSign;

      void main() {
        vec3 gold = vec3(0.815, 0.665, 0.335);
        vec3 buyEmerald = vec3(0.075, 0.565, 0.365);
        vec3 sellBronze = vec3(0.785, 0.475, 0.215);
        vec3 stressCrimson = vec3(0.765, 0.165, 0.265);

        float dirSpeed = vFlowSign >= 0.0 ? 1.8 : -1.8;
        float packet = exp(-pow(fract(vArcT * 2.0 - uTime * dirSpeed * 0.35) - 0.5, 2.0) * 22.0);

        vec3 tradeCol = vFlowSign > 0.2
          ? buyEmerald
          : (vFlowSign < -0.2 ? sellBronze : gold);

        vec3 base = mix(gold, tradeCol, clamp(uRebalanceImpulse, 0.0, 1.0) * 0.78);
        base = mix(base, stressCrimson, uStressMode * 0.65);

        float edgeFade = sin(clamp(vArcT, 0.02, 0.98) * 3.14159265);
        float alpha = clamp((0.36 + 0.48 * packet + 0.28 * uRebalanceImpulse) * (0.45 + 0.55 * edgeFade), 0.12, 0.96);

        gl_FragColor = vec4(base * (0.9 + 0.55 * packet), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.userData.tvtCustomShader = 'CovarianceFilamentGLSL';
  return mat;
}

/**
 * 5. CutawayStrataGLSL
 * Geological risk-return cross-section strata wall & Tangency Sharpe Crown Ring
 * revealing internal iso-variance layers and drawdown depth during Cutaway mode.
 */
export function createCutawayStrataMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uNightFactor: { value: 0 },
      uStressIntensity: { value: 0 },
      uOpacity: { value: 0.94 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uNightFactor;
      uniform float uStressIntensity;
      uniform float uOpacity;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        float h = clamp(vUv.y, 0.0, 1.0);
        vec3 deepTravertine = mix(vec3(0.85, 0.81, 0.73), vec3(0.10, 0.15, 0.13), uNightFactor);
        vec3 emeraldCore = vec3(0.065, 0.345, 0.220);
        vec3 goldVein = vec3(0.84, 0.69, 0.36);
        vec3 crimsonShock = vec3(0.74, 0.16, 0.25);

        vec3 col = mix(deepTravertine, emeraldCore, smoothstep(0.15, 0.88, h));
        col = mix(col, crimsonShock, uStressIntensity * smoothstep(0.35, 0.95, vUv.x) * 0.68);

        // Stratified horizontal Sharpe bands + animated diagnostic scan pulse
        float strata = 1.0 - smoothstep(0.0, 0.045, abs(fract(h * 7.0) - 0.5));
        float scan = exp(-pow(fract(vUv.x - uTime * 0.22) - 0.5, 2.0) * 32.0);
        col = mix(col, goldVein, clamp(strata * 0.52 + scan * 0.28, 0.0, 0.85));

        gl_FragColor = vec4(col, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.userData.tvtCustomShader = 'CutawayStrataGLSL';
  return mat;
}
