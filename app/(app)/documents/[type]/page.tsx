'use client';

import React, { use } from 'react';
import DocumentPage from '@/components/DocumentPage';
import { DOC_TYPES } from '@/lib/docsClient';
import { Result } from 'antd';

export default function DocTypePage({ params }: { params: Promise<{ type: string }> }) {
  const { type } = use(params);
  if (!DOC_TYPES[type]) {
    return <Result status="404" title="نوع سند یافت نشد" subTitle={`مسیر ${type} معتبر نیست`} />;
  }
  return <DocumentPage type={type} />;
}
