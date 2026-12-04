import { lazy, Suspense } from 'react';

// The 3D engine is loaded on demand so the admin UI stays light.
const OfficeScene = lazy(() => import('../office/OfficeScene'));

export function OfficeStage() {
  return (
    <Suspense fallback={<div className="grid flex-1 place-items-center text-xs text-text-3">Carregando escritório…</div>}>
      <OfficeScene />
    </Suspense>
  );
}
