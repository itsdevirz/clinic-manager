import React, { useMemo, useState } from 'react';
import { Search, FileText, Users, ClipboardList, Stethoscope, X } from 'lucide-react';
import { Admission, Patient, ServiceDefinition, AdmissionServiceItem } from '../../types';
import { formatToman } from '../../utils/persianDate';

interface ClinicAnalyticsProps {
  admissions: Admission[];
  patients: Patient[];
  services: ServiceDefinition[];
}

interface ServiceVisitRow {
  id: string;
  patientId: string;
  firstName: string;
  lastName: string;
  nationalId: string;
  phone: string;
  serviceId: string;
  serviceName: string;
  operatorName: string;
  payableAmount: number;
  date: string;
}

const normalize = (value: unknown) => String(value ?? '').toLocaleLowerCase().trim();

export const ClinicAnalytics: React.FC<ClinicAnalyticsProps> = ({
  admissions,
  patients,
  services,
}) => {
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [serviceSearch, setServiceSearch] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');

  // Legacy admissions without registrationStatus are treated as finalized unless temporary/cancelled.
  const finalizedAdmissions = useMemo(
    () => admissions.filter((admission) =>
      admission.status !== 'cancelled' && admission.registrationStatus !== 'temporary'
    ).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)),
    [admissions]
  );

  const filteredInvoices = useMemo(() => {
    const query = normalize(invoiceSearch);
    if (!query) return finalizedAdmissions;
    return finalizedAdmissions.filter((admission) => {
      const patient = patients.find((item) => item.id === admission.patientId);
      return [
        admission.admissionNumber,
        admission.patientName,
        admission.patientPhone,
        admission.patientNationalId,
        admission.serviceName,
        admission.operatorName,
        patient?.firstName,
        patient?.lastName,
      ].some((value) => normalize(value).includes(query));
    });
  }, [finalizedAdmissions, invoiceSearch, patients]);

  const serviceOptions = useMemo(() => {
    const options = new Map<string, { id: string; name: string }>();
    services.forEach((service) => options.set(service.id, { id: service.id, name: service.name }));
    finalizedAdmissions.forEach((admission) => {
      const items = admission.serviceItems?.length
        ? admission.serviceItems
        : [{ serviceId: admission.serviceId, serviceName: admission.serviceName } as AdmissionServiceItem];
      items.forEach((item) => {
        const id = item.serviceId || item.serviceName;
        if (id && !options.has(id)) options.set(id, { id, name: item.serviceName || 'خدمت ثبت‌شده' });
      });
    });
    return Array.from(options.values()).sort((a, b) => a.name.localeCompare(b.name, 'fa'));
  }, [services, finalizedAdmissions]);

  const visibleServiceOptions = useMemo(() => {
    const query = normalize(serviceSearch);
    return query ? serviceOptions.filter((service) => normalize(service.name).includes(query)) : serviceOptions;
  }, [serviceOptions, serviceSearch]);

  const serviceRows = useMemo<ServiceVisitRow[]>(() => {
    const rows: ServiceVisitRow[] = [];
    finalizedAdmissions.forEach((admission) => {
      const patient = patients.find((item) => item.id === admission.patientId);
      const items = admission.serviceItems?.length
        ? admission.serviceItems
        : [{
            serviceId: admission.serviceId,
            serviceName: admission.serviceName,
            quantity: admission.quantity || 1,
            unitPrice: admission.basePrice || admission.finalAmount || 0,
            totalAmount: admission.finalAmount || 0,
          } as AdmissionServiceItem];

      const grossAmounts = items.map((item) => Math.max(0, Number(item.totalAmount) || (Number(item.unitPrice) || 0) * (Number(item.quantity) || 1)));
      const grossTotal = grossAmounts.reduce((sum, amount) => sum + amount, 0);
      let allocated = 0;

      items.forEach((item, index) => {
        const gross = grossAmounts[index];
        const payableAmount = index === items.length - 1
          ? Math.max(0, (admission.finalAmount || 0) - allocated)
          : grossTotal > 0
            ? Math.round((admission.finalAmount || 0) * gross / grossTotal)
            : Math.round((admission.finalAmount || 0) / items.length);
        allocated += payableAmount;

        rows.push({
          id: `${admission.id}-${item.serviceId || item.serviceName}-${index}`,
          patientId: admission.patientId,
          firstName: patient?.firstName || admission.patientName.split(' ')[0] || '—',
          lastName: patient?.lastName || admission.patientName.split(' ').slice(1).join(' ') || '—',
          nationalId: patient?.nationalId || admission.patientNationalId || '—',
          phone: patient?.phone || admission.patientPhone || '—',
          serviceId: item.serviceId || item.serviceName,
          serviceName: item.serviceName || admission.serviceName,
          operatorName: admission.operatorName || '—',
          payableAmount,
          date: admission.date,
        });
      });
    });

    return rows.filter((row) => !selectedServiceId || row.serviceId === selectedServiceId);
  }, [finalizedAdmissions, patients, selectedServiceId]);

  const totalFinalizedAmount = useMemo(
    () => finalizedAdmissions.reduce((sum, admission) => sum + (admission.finalAmount || 0), 0),
    [finalizedAdmissions]
  );

  return (
    <div className="space-y-6" dir="rtl">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold">
            <FileText className="h-4 w-4 text-sky-600" /> تعداد کل فاکتورهای نهایی‌شده
          </div>
          <div className="mt-3 text-3xl font-black font-mono tabular-nums text-slate-900">{finalizedAdmissions.length.toLocaleString('fa-IR')}</div>
          <div className="mt-1 text-[11px] text-slate-400">فاکتورهای غیرموقت و ابطال‌نشده</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold">
            <Users className="h-4 w-4 text-emerald-600" /> تعداد مراجعین دارای فاکتور نهایی
          </div>
          <div className="mt-3 text-3xl font-black font-mono tabular-nums text-slate-900">{new Set(finalizedAdmissions.map((item) => item.patientId)).size.toLocaleString('fa-IR')}</div>
          <div className="mt-1 text-[11px] text-slate-400">بیماران یکتا</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold">
            <ClipboardList className="h-4 w-4 text-violet-600" /> مجموع مبلغ نهایی قابل پرداخت
          </div>
          <div className="mt-3 text-2xl font-black font-mono tabular-nums text-slate-900">{formatToman(totalFinalizedAmount)} <span className="text-xs font-medium">تومان</span></div>
          <div className="mt-1 text-[11px] text-slate-400">مجموع مبلغ نهایی فاکتورها</div>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div>
          <h3 className="font-bold text-slate-900 text-sm">جستجوی فاکتورهای نهایی‌شده</h3>
          <p className="mt-1 text-xs text-slate-500">جستجو بر اساس نام بیمار، کد ملی، شماره تماس، شماره فاکتور، خدمت یا اپراتور</p>
        </div>
        <div className="relative">
          <Search className="absolute right-3 top-3 h-4 w-4 text-slate-400" />
          <input
            value={invoiceSearch}
            onChange={(event) => setInvoiceSearch(event.target.value)}
            placeholder="نام، کد ملی، شماره تماس، شماره فاکتور..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-9 pl-10 text-xs outline-none transition focus:border-sky-400 focus:bg-white focus:ring-2 focus:ring-sky-100"
          />
          {invoiceSearch && <button type="button" onClick={() => setInvoiceSearch('')} className="absolute left-3 top-2.5 text-slate-400 hover:text-slate-700" aria-label="پاک کردن جستجو"><X className="h-4 w-4" /></button>}
        </div>
        <div className="text-xs text-slate-500">نمایش <strong className="text-slate-800">{filteredInvoices.length.toLocaleString('fa-IR')}</strong> فاکتور از مجموع <strong className="text-slate-800">{finalizedAdmissions.length.toLocaleString('fa-IR')}</strong> فاکتور نهایی</div>
        <div className="overflow-x-auto rounded-xl border border-slate-100">
          <table className="w-full min-w-[760px] text-right text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-3 py-3 font-semibold">شماره فاکتور</th>
                <th className="px-3 py-3 font-semibold">نام بیمار</th>
                <th className="px-3 py-3 font-semibold">خدمت</th>
                <th className="px-3 py-3 font-semibold">اپراتور</th>
                <th className="px-3 py-3 font-semibold">تاریخ</th>
                <th className="px-3 py-3 font-semibold">مبلغ نهایی قابل پرداخت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInvoices.map((admission) => (
                <tr key={admission.id} className="hover:bg-slate-50/80">
                  <td className="px-3 py-3 font-mono text-slate-600">{admission.admissionNumber}</td>
                  <td className="px-3 py-3 font-semibold text-slate-900">{admission.patientName}</td>
                  <td className="px-3 py-3 text-slate-700">{admission.serviceItems?.length ? admission.serviceItems.map((item) => item.serviceName).join('، ') : admission.serviceName}</td>
                  <td className="px-3 py-3 text-slate-600">{admission.operatorName}</td>
                  <td className="px-3 py-3 font-mono text-slate-500">{admission.date}</td>
                  <td className="px-3 py-3 whitespace-nowrap font-mono font-bold text-emerald-700">{formatToman(admission.finalAmount)} تومان</td>
                </tr>
              ))}
              {filteredInvoices.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-400">فاکتوری با این مشخصات پیدا نشد.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex items-start gap-2">
          <Stethoscope className="mt-0.5 h-4 w-4 text-indigo-600" />
          <div>
            <h3 className="font-bold text-slate-900 text-sm">تعداد کل خدمات به تفکیک</h3>
            <p className="mt-1 text-xs text-slate-500">خدمت را انتخاب کنید تا تمام مراجعینی که آن خدمت را در فاکتور نهایی دریافت کرده‌اند نمایش داده شوند.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
          <div className="relative">
            <Search className="absolute right-3 top-3 h-4 w-4 text-slate-400" />
            <input value={serviceSearch} onChange={(event) => setServiceSearch(event.target.value)} placeholder="جستجوی نام خدمت..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-9 pl-3 text-xs outline-none focus:border-sky-400 focus:bg-white" />
          </div>
          <select value={selectedServiceId} onChange={(event) => setSelectedServiceId(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs outline-none focus:border-sky-400">
            <option value="">انتخاب خدمت برای مشاهده آمار</option>
            {visibleServiceOptions.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
          </select>
        </div>
        {selectedServiceId ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-indigo-50 px-3 py-2.5 text-xs text-indigo-900">
              <span>تعداد مراجعین یکتا برای این خدمت</span>
              <strong className="font-mono text-base">{new Set(serviceRows.map((row) => row.patientId)).size.toLocaleString('fa-IR')} نفر <span className="text-[10px] font-medium">({serviceRows.length.toLocaleString('fa-IR')} مراجعه)</span></strong>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full min-w-[900px] text-right text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-3 font-semibold">نام</th>
                    <th className="px-3 py-3 font-semibold">نام خانوادگی</th>
                    <th className="px-3 py-3 font-semibold">کد ملی</th>
                    <th className="px-3 py-3 font-semibold">شماره تماس</th>
                    <th className="px-3 py-3 font-semibold">خدمت</th>
                    <th className="px-3 py-3 font-semibold">اپراتور</th>
                    <th className="px-3 py-3 font-semibold">هزینه پرداختی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {serviceRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/80">
                      <td className="px-3 py-3 font-semibold text-slate-900">{row.firstName}</td>
                      <td className="px-3 py-3 text-slate-800">{row.lastName}</td>
                      <td className="px-3 py-3 font-mono text-slate-600">{row.nationalId}</td>
                      <td className="px-3 py-3 font-mono text-slate-600">{row.phone}</td>
                      <td className="px-3 py-3 text-slate-700">{row.serviceName}</td>
                      <td className="px-3 py-3 text-slate-700">{row.operatorName}</td>
                      <td className="px-3 py-3 whitespace-nowrap font-mono font-bold text-emerald-700">{formatToman(row.payableAmount)} تومان</td>
                    </tr>
                  ))}
                  {serviceRows.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">برای این خدمت فاکتور نهایی ثبت نشده است.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">برای مشاهده فهرست بیماران، ابتدا یک خدمت را انتخاب کنید.</div>
        )}
      </section>
    </div>
  );
};
