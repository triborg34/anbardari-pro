export type DocMetaClient = {
  key: string;
  label: string;
  title: string;
  module: string;
  party: 'person' | 'none';
  warehouses: 'single' | 'double' | 'production';
  stock: boolean;
  color: string;
  /** سند پس از ثبت قابل ویرایش است */
  editable?: boolean;
};

export const DOC_TYPES: Record<string, DocMetaClient> = {
  receipt: { key: 'receipt', label: 'ورود کالا', title: 'رسید ورود کالا', module: 'receipt', party: 'person', warehouses: 'single', stock: true, color: '#16a34a', editable: true },
  issue: { key: 'issue', label: 'خروج کالا', title: 'حواله خروج کالا', module: 'issue', party: 'person', warehouses: 'single', stock: true, color: '#dc2626', editable: true },
  return_in: { key: 'return_in', label: 'برگشت از ورود کالا', title: 'برگشت از ورود کالا', module: 'return_in', party: 'person', warehouses: 'single', stock: true, color: '#f59e0b', editable: true },
  return_out: { key: 'return_out', label: 'برگشت از خروج کالا', title: 'برگشت از خروج کالا', module: 'return_out', party: 'person', warehouses: 'single', stock: true, color: '#0ea5e9', editable: true },
  transfer: { key: 'transfer', label: 'انتقال کالا بین انبارها', title: 'برگه انتقال کالا', module: 'transfer', party: 'none', warehouses: 'double', stock: true, color: '#7c3aed' },
  production: { key: 'production', label: 'تولید کالا', title: 'برگه تولید کالا', module: 'production', party: 'none', warehouses: 'production', stock: true, color: '#0d9488', editable: true },
  decomposition: { key: 'decomposition', label: 'تجزیه کالا', title: 'برگه تجزیه کالا', module: 'decomposition', party: 'none', warehouses: 'production', stock: true, color: '#ea580c', editable: true },
  purchase_request: { key: 'purchase_request', label: 'درخواست خرید کالا', title: 'برگه درخواست خرید کالا', module: 'purchase_request', party: 'person', warehouses: 'single', stock: false, color: '#64748b' },
};
