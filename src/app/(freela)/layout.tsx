import type { ReactNode } from 'react';
import { FreelaNav } from '@/features/freela/components/freela-nav';

export default function FreelaLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <FreelaNav />
      {children}
    </>
  );
}
