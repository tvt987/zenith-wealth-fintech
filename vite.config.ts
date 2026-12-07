import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2022',
    chunkSizeWarningLimit: 600,
    modulePreload: {
      polyfill: false,
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !dep.includes('workbench-deep') &&
            !dep.includes('postprocessing') &&
            !dep.includes('three-postprocessing') &&
            !dep.includes('lazyVaultPostFx') &&
            !dep.includes('PortfolioOptimizer') &&
            !dep.includes('FireSimulator') &&
            !dep.includes('CrisisReplay') &&
            !dep.includes('TaxAndGoals') &&
            !dep.includes('TaxFxHedging') &&
            !dep.includes('EstateTransfer') &&
            !dep.includes('Advisory') &&
            !dep.includes('Blueprint') &&
            !dep.includes('Booking') &&
            !dep.includes('SavedPlans') &&
            !dep.includes('ProjectDocsDrawer'),
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.split('\\').join('/');
          if (
            n.includes('vite/preload-helper') ||
            n.includes('/node_modules/react/') ||
            n.includes('/node_modules/react-dom/') ||
            n.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (
            n.includes('/node_modules/three/examples/jsm/postprocessing/') ||
            n.includes('/node_modules/three/examples/jsm/shaders/') ||
            n.includes('/src/stage3d/lazyVaultPostFx')
          ) {
            return 'three-postprocessing';
          }
          if (n.includes('/node_modules/three/')) {
            return 'vendor-three';
          }
          if (
            n.includes('/src/components/WealthFrontier3DStage') ||
            n.includes('/src/stage3d/') ||
            n.includes('/src/engines/clientPerfTelemetryGuard') ||
            n.includes('/src/engines/portfolio') ||
            n.includes('/src/engines/wealthEngine') ||
            n.includes('/src/engines/frontierEngine') ||
            n.includes('/src/engines/format') ||
            n.includes('/src/engines/wave9Studio') ||
            n.includes('/src/engines/wealthActivityDirector') ||
            n.includes('/src/engines/vaultAudioFoley') ||
            n.includes('/src/engines/vaultGuidedTour') ||
            n.includes('/src/components/Icons')
          ) {
            return 'hero-stage';
          }
          if (
            n.includes('/src/components/WorkbenchDeepSuite') ||
            n.includes('/src/engines/stressTestEngine') ||
            n.includes('/src/engines/taxGoalsEngine') ||
            n.includes('/src/engines/estateTransferEngine') ||
            n.includes('/src/engines/exportEngine') ||
            n.includes('/src/i18n/')
          ) {
            return 'workbench-deep';
          }
          return undefined;
        },
      },
    },
  },
});
