'use client';

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';

// Pull-to-refresh (mobile): arrastar de cima p/ baixo com a tela no topo
// recarrega os dados (invalida as queries do React Query → refetch).
// Ativo apenas no layout mobile (< lg), onde a janela rola.
const THRESHOLD = 70; // distância p/ disparar o refresh
const MAX = 110; // limite visual do arraste

export default function PullToRefresh({ children }) {
  const qc = useQueryClient();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const s = useRef({ startY: null, pull: 0, active: false, refreshing: false });

  useEffect(() => {
    s.current.refreshing = refreshing;
  }, [refreshing]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isMobile = () => window.matchMedia('(max-width: 1023px)').matches;
    const scroller = () => document.scrollingElement || document.documentElement;

    const onStart = (e) => {
      if (s.current.refreshing || !isMobile()) return;
      if (e.touches.length === 1 && scroller().scrollTop <= 0) {
        s.current.startY = e.touches[0].clientY;
        s.current.active = true;
      } else {
        s.current.active = false;
      }
    };

    const onMove = (e) => {
      if (!s.current.active || s.current.startY == null || s.current.refreshing) return;
      const dy = e.touches[0].clientY - s.current.startY;
      if (dy > 0 && scroller().scrollTop <= 0) {
        const dist = Math.min(dy * 0.5, MAX); // resistência
        s.current.pull = dist;
        setPull(dist);
        if (dist > 4 && e.cancelable) e.preventDefault(); // segura o scroll nativo
      } else {
        s.current.pull = 0;
        setPull(0);
      }
    };

    const onEnd = () => {
      if (!s.current.active) return;
      s.current.active = false;
      s.current.startY = null;
      if (s.current.pull >= THRESHOLD && !s.current.refreshing) {
        setRefreshing(true);
        setPull(THRESHOLD);
        Promise.resolve(qc.invalidateQueries())
          .catch(() => {})
          .finally(() => {
            setRefreshing(false);
            s.current.pull = 0;
            setPull(0);
          });
      } else {
        s.current.pull = 0;
        setPull(0);
      }
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
  }, [qc]);

  const visible = pull > 0 || refreshing;
  const progress = Math.min(pull / THRESHOLD, 1);

  return (
    <>
      <div
        className="lg:hidden fixed left-1/2 z-[100] pointer-events-none"
        style={{
          top: 8,
          transform: `translateX(-50%) translateY(${visible ? Math.min(pull, MAX) : -48}px)`,
          opacity: visible ? 1 : 0,
          transition: s.current.active ? 'none' : 'transform 0.2s ease, opacity 0.2s ease',
        }}
      >
        <div className="bg-white shadow-lg border border-slate-200 rounded-full p-2">
          <RefreshCw
            className={`w-5 h-5 text-slate-700 ${refreshing ? 'animate-spin' : ''}`}
            style={refreshing ? undefined : { transform: `rotate(${progress * 270}deg)` }}
          />
        </div>
      </div>
      {children}
    </>
  );
}
