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
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.split('\\').join('/');
          if (
            n.includes('/node_modules/react/') ||
            n.includes('/node_modules/react-dom/') ||
            n.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react';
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
            n.includes('/src/engines/taxGoalsEngine') ||
            n.includes('/src/engines/vietqr') ||
            n.includes('/src/components/Icons')
          ) {
            return 'hero-stage';
          }
          if (
            n.includes('/node_modules/qrcode/') ||
            n.includes('/node_modules/dijkstrajs/') ||
            n.includes('/node_modules/encode-utf8/') ||
            n.includes('/node_modules/pngjs/') ||
            n.includes('/src/components/WorkbenchDeepSuite') ||
            n.includes('/src/components/FireSimulatorSection') ||
            n.includes('/src/components/PortfolioOptimizerSection') ||
            n.includes('/src/components/EfficientFrontierChart') ||
            n.includes('/src/components/MonteCarloFanChart') ||
            n.includes('/src/components/CrisisReplayPanel') ||
            n.includes('/src/components/StressTestSection') ||
            n.includes('/src/components/TaxAndGoalsSection') ||
            n.includes('/src/components/TaxFxHedgingPanel') ||
            n.includes('/src/components/EstateTransferStudio') ||
            n.includes('/src/components/AdvisorySection') ||
            n.includes('/src/components/BlueprintPrintModal') ||
            n.includes('/src/components/PrintBlueprint') ||
            n.includes('/src/components/BookingModal') ||
            n.includes('/src/components/VietQrCheckoutModal') ||
            n.includes('/src/components/SavedPlansDrawer') ||
            n.includes('/src/engines/stressTestEngine') ||
            n.includes('/src/engines/taxFxEngine') ||
            n.includes('/src/engines/estateTransferEngine') ||
            n.includes('/src/engines/exportEngine') ||
            n.includes('/src/i18n/') ||
            n.includes('/src/data/')
          ) {
            return 'workbench-deep';
          }
          return undefined;
        },
      },
    },
  },
});
