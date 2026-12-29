import { createFileRoute } from '@tanstack/react-router';
import { FillerSimulatorPage } from '../../pages/system/FillerSimulatorPage.tsx';

export const Route = createFileRoute('/system/filler-simulator')({
  component: FillerSimulatorPage,
});
