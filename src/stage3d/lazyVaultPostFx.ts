import * as THREE from 'three';

export interface LazyPostFxPipeline {
  render(): void;
  setSize(width: number, height: number, pixelRatio: number): void;
  dispose(): void;
}

/**
 * Lazily loads Three.js EffectComposer + RenderPass + UnrealBloomPass + OutputPass
 * via dynamic `import()` ONLY on verified discrete GPUs (`allowLazyBloom === true`).
 * Strictly bypassed on SwiftShader (`balanced-swiftshader`) and integrated GPUs so
 * T=0 eager bundles never fetch or parse post-processing shaders.
 */
export async function loadLazyVaultPostFx(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  pixelRatio: number,
): Promise<LazyPostFxPipeline | null> {
  try {
    const [
      { EffectComposer },
      { RenderPass },
      { UnrealBloomPass },
      { OutputPass },
    ] = await Promise.all([
      import('three/examples/jsm/postprocessing/EffectComposer.js'),
      import('three/examples/jsm/postprocessing/RenderPass.js'),
      import('three/examples/jsm/postprocessing/UnrealBloomPass.js'),
      import('three/examples/jsm/postprocessing/OutputPass.js'),
    ]);

    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
      0.14, // Refined Swiss gold/emerald micro-bloom, preserves alabaster clarity
      0.30,
      0.94,
    );
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    return {
      render() {
        composer.render();
      },
      setSize(w: number, h: number, pr: number) {
        composer.setPixelRatio(pr);
        composer.setSize(w, h);
        bloomPass.setSize(Math.max(1, w), Math.max(1, h));
      },
      dispose() {
        bloomPass.dispose();
        outputPass.dispose();
        composer.dispose();
      },
    };
  } catch {
    return null;
  }
}
