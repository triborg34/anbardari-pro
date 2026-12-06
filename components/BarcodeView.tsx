'use client';

import React, { useEffect, useRef } from 'react';

export default function BarcodeView({
  value,
  height = 40,
  width = 1.4,
  fontSize = 11,
  displayValue = true,
}: {
  value: string;
  height?: number;
  width?: number;
  fontSize?: number;
  displayValue?: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!ref.current || !value) return;
      try {
        const mod = await import('jsbarcode');
        const JsBarcode = (mod as any).default || mod;
        if (cancelled || !ref.current) return;
        JsBarcode(ref.current, value, {
          format: 'CODE128',
          height,
          width,
          fontSize,
          displayValue,
          margin: 2,
          background: '#ffffff',
          lineColor: '#000000',
        });
      } catch {
        /* ignore invalid barcode */
      }
    })();
    return () => { cancelled = true; };
  }, [value, height, width, fontSize, displayValue]);

  if (!value) return <span className="anb-muted">بدون بارکد</span>;
  return <svg ref={ref} className="anb-barcode" />;
}
