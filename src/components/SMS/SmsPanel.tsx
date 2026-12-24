import React, { useMemo, useState } from 'react';
import { MessageSquare, Users, UserRound, Search, Send, Save, Pencil, Trash2, CheckSquare, Square, FileText, Loader2 } from 'lucide-react';
import { Patient, Admission, ServiceDefinition, SmsTemplate } from '../../types';
import { PersianDatePicker } from '../Common/PersianDatePicker';
import { sendSms } from '../../utils/api';

interface SmsPanelProps {
  patients: Patient[];
  admissions: Admission[];
  services: ServiceDefinition[];
  templates: SmsTemplate[];
  onUpdateTemplates: (templates: SmsTemplate[]) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type PanelMode = 'single' | 'group';

const normalizeDigits = (value: string) =>
  value.replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));

const normalizeDate = (value: string) =>
  normalizeDigits(value || '').replace(/-/g, '/');

const patientName = (patient: Patient) => `${patient.firstName} ${patient.lastName}`.trim();

export const SmsPanel: React.FC<SmsPanelProps> = ({
  patients,
  admissions,
  services,
  templates,
  onUpdateTemplates,
  onToast,
}) => {
  const [mode, setMode] = useState<PanelMode>('single');
  const [singleQuery, setSingleQuery] = useState('');
  const [selectedSinglePatient, setSelectedSinglePatient] = useState<Patient | null>(null);
  const [serviceId, setServiceId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [groupSearchDone, setGroupSearchDone] = useState(false);
  const [groupPatientIds, setGroupPatientIds] = useState<string[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [templateTitle, setTemplateTitle] = useState('');
  const [templateText, setTemplateText] = useState('');
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);

  const singleResults = useMemo(() => {
    const query = normalizeDigits(singleQuery.trim().toLocaleLowerCase());
    if (!query) return [];
    return patients.filter((patient) => {
      const name = patientName(patient).toLocaleLowerCase();
      return normalizeDigits(name).includes(query)
        || normalizeDigits(patient.nationalId || '').includes(query)
        || normalizeDigits(patient.phone || '').includes(query);
    }).slice(0, 50);
  }, [patients, singleQuery]);

  const groupPatients = useMemo(
    () => patients.filter((patient) => groupPatientIds.includes(patient.id)),
    [patients, groupPatientIds]
  );

  const runGroupSearch = () => {
    if (!serviceId) {
      onToast('ابتدا خدمت موردنظر را انتخاب کنید.', 'error');
      return;
    }
    if (!fromDate || !toDate) {
      onToast('بازه زمانی شروع و پایان را مشخص کنید.', 'error');
      return;
    }
    const start = normalizeDate(fromDate);
    const end = normalizeDate(toDate);
    if (start > end) {
      onToast('تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد.', 'error');
      return;
    }

    const matched = new Set<string>();
    admissions.forEach((admission) => {
      if (admission.status === 'cancelled' || admission.voidedAt || admission.registrationStatus === 'temporary') return;
      const visitDate = normalizeDate(admission.date);
      if (!visitDate || visitDate < start || visitDate > end) return;

      const items = admission.serviceItems?.length
        ? admission.serviceItems
        : [{ serviceId: admission.serviceId, serviceName: admission.serviceName }];
      if (items.some((item) => item.serviceId === serviceId)) matched.add(admission.patientId);
    });

    const validIds = patients
      .filter((patient) => matched.has(patient.id) && Boolean(patient.phone?.trim()))
      .map((patient) => patient.id);
    setGroupPatientIds(validIds);
    setSelectedGroupIds(validIds);
    setGroupSearchDone(true);
    onToast(`${validIds.length} بیمار دارای شماره تماس پیدا شد.`, 'info');
  };

  const toggleGroupPatient = (id: string) => {
    setSelectedGroupIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  };

  const applyTemplate = (template: SmsTemplate) => {
    setMessage(template.message);
    onToast(`قالب «${template.title}» انتخاب شد.`, 'info');
  };

  const saveTemplate = () => {
    const title = templateTitle.trim();
    const text = templateText.trim();
    if (!title || !text) {
      onToast('عنوان و متن پیام آماده را وارد کنید.', 'error');
      return;
    }
    if (editingTemplateId) {
      onUpdateTemplates(templates.map((item) => item.id === editingTemplateId ? { ...item, title, message: text } : item));
      onToast('قالب پیام ویرایش شد.');
    } else {
      onUpdateTemplates([...templates, { id: `sms-${Date.now()}`, title, message: text }]);
      onToast('قالب پیام ذخیره شد.');
    }
    setTemplateTitle('');
    setTemplateText('');
    setEditingTemplateId(null);
  };

  const editTemplate = (template: SmsTemplate) => {
    setEditingTemplateId(template.id);
    setTemplateTitle(template.title);
    setTemplateText(template.message);
  };

  const deleteTemplate = (id: string) => {
    if (!window.confirm('این قالب پیام حذف شود؟')) return;
    onUpdateTemplates(templates.filter((item) => item.id !== id));
    if (editingTemplateId === id) {
      setEditingTemplateId(null);
      setTemplateTitle('');
      setTemplateText('');
    }
    onToast('قالب پیام حذف شد.', 'info');
  };

  const send = async () => {
    const recipients = mode === 'single'
      ? (selectedSinglePatient ? [selectedSinglePatient] : [])
      : groupPatients.filter((patient) => selectedGroupIds.includes(patient.id));
    if (!recipients.length) {
      onToast('حداقل یک بیمار را انتخاب کنید.', 'error');
      return;
    }
    if (!message.trim()) {
      onToast('متن پیامک را وارد کنید یا یک قالب آماده انتخاب کنید.', 'error');
      return;
    }
    const withoutPhone = recipients.filter((patient) => !/^09\\d{9}$/.test(normalizeDigits(patient.phone || '').trim()));
    if (withoutPhone.length) {
      onToast(`${withoutPhone.length} بیمار شماره همراه معتبر ندارند و از ارسال حذف شدند.`, 'info');
    }
    const validRecipients = recipients.filter((patient) => /^09\\d{9}$/.test(normalizeDigits(patient.phone || '').trim()));
    if (!validRecipients.length) {
      onToast('شماره همراه معتبر برای ارسال وجود ندارد.', 'error');
      return;
    }

    setSending(true);
    try {
      const result = await sendSms(validRecipients.map((patient) => ({
        patientId: patient.id,
        patientName: patientName(patient),
        phone: normalizeDigits(patient.phone).trim(),
      })), message.trim());
      if (result.sent > 0) {
        onToast(`پیامک برای ${result.sent} نفر ارسال شد.`, result.failed > 0 ? 'info' : 'success');
        if (mode === 'single' && result.failed === 0) setSelectedSinglePatient(null);
      }
      if (result.failed > 0 || !result.success) {
        onToast(result.message || `ارسال برای ${result.failed} نفر ناموفق بود.`, 'error');
      }
      if (result.success) setMessage('');
    } catch (error: any) {
      onToast(error?.message || 'ارتباط با سرویس پیامک برقرار نشد.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5" dir="rtl">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><MessageSquare className="h-5 w-5" /></div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">پنل پیامکی</h3>
            <p className="mt-1 text-xs text-slate-500">ارسال پیام تکی و گروهی برای بیماران ثبت‌شده</p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button type="button" onClick={() => setMode('single')} className={`flex items-center justify-center gap-2 rounded-lg px-3 py-3 text-xs font-semibold transition-colors ${mode === 'single' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}>
            <UserRound className="h-4 w-4" /> پیام تکی
          </button>
          <button type="button" onClick={() => setMode('group')} className={`flex items-center justify-center gap-2 rounded-lg px-3 py-3 text-xs font-semibold transition-colors ${mode === 'group' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}>
            <Users className="h-4 w-4" /> پیام گروهی
          </button>
        </div>
      </div>

      {mode === 'single' ? (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
          <div>
            <h4 className="text-sm font-bold text-slate-900">انتخاب بیمار</h4>
            <p className="mt-1 text-xs text-slate-500">جستجو بر اساس نام، کد ملی یا شماره تماس</p>
          </div>
          <div className="relative">
            <Search className="absolute right-3 top-3 h-4 w-4 text-slate-400" />
            <input value={singleQuery} onChange={(event) => { setSingleQuery(event.target.value); setSelectedSinglePatient(null); }} placeholder="نام، کد ملی یا شماره تماس بیمار..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pr-10 pl-4 text-xs outline-none transition-colors focus:border-sky-500 focus:bg-white" />
          </div>
          {singleQuery.trim() && (
            <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-100">
              {singleResults.length ? singleResults.map((patient) => (
                <button key={patient.id} type="button" onClick={() => setSelectedSinglePatient(patient)} className={`flex w-full items-center justify-between border-b border-slate-100 px-4 py-3 text-right last:border-0 ${selectedSinglePatient?.id === patient.id ? 'bg-sky-50' : 'hover:bg-slate-50'}`}>
                  <span><span className="block text-xs font-semibold text-slate-800">{patientName(patient)}</span><span className="mt-1 block text-[11px] text-slate-400">{patient.nationalId || 'بدون کد ملی'} · {patient.phone || 'بدون شماره تماس'}</span></span>
                  <span className={`rounded-lg px-2 py-1 text-[10px] ${selectedSinglePatient?.id === patient.id ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-500'}`}>{selectedSinglePatient?.id === patient.id ? 'انتخاب شد' : 'انتخاب'}</span>
                </button>
              )) : <p className="p-4 text-center text-xs text-slate-400">بیماری با این مشخصات پیدا نشد.</p>}
            </div>
          )}
          {selectedSinglePatient && <div className="rounded-xl border border-sky-100 bg-sky-50 p-3 text-xs text-sky-900">گیرنده: <strong>{patientName(selectedSinglePatient)}</strong> — {selectedSinglePatient.phone}</div>}
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
          <div>
            <h4 className="text-sm font-bold text-slate-900">جستجوی بیماران بر اساس خدمت</h4>
            <p className="mt-1 text-xs text-slate-500">بیمارانی که خدمت انتخاب‌شده را در بازه زمانی مشخص دریافت کرده‌اند.</p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">خدمت</label>
              <select value={serviceId} onChange={(event) => { setServiceId(event.target.value); setGroupSearchDone(false); }} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs outline-none focus:border-sky-500">
                <option value="">انتخاب خدمت...</option>
                {services.filter((service) => service.active).map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
              </select>
            </div>
            <PersianDatePicker value={fromDate} onChange={(value) => { setFromDate(value); setGroupSearchDone(false); }} label="از تاریخ:" placeholder="تاریخ شروع..." presets={[]} />
            <PersianDatePicker value={toDate} onChange={(value) => { setToDate(value); setGroupSearchDone(false); }} label="تا تاریخ:" placeholder="تاریخ پایان..." presets={[]} />
          </div>
          <button type="button" onClick={runGroupSearch} className="flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700"><Search className="h-4 w-4" /> جستجوی بیماران</button>
          {groupSearchDone && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <span className="text-xs font-semibold text-slate-700">{groupPatients.length} بیمار پیدا شد · {selectedGroupIds.length} نفر انتخاب‌شده</span>
                <button type="button" onClick={() => setSelectedGroupIds(selectedGroupIds.length === groupPatients.length ? [] : groupPatients.map((patient) => patient.id))} className="text-xs font-semibold text-sky-700">{selectedGroupIds.length === groupPatients.length ? 'لغو انتخاب همه' : 'انتخاب همه'}</button>
              </div>
              <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-100">
                {groupPatients.length ? groupPatients.map((patient) => {
                  const selected = selectedGroupIds.includes(patient.id);
                  return <button key={patient.id} type="button" onClick={() => toggleGroupPatient(patient.id)} className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-right last:border-0 hover:bg-slate-50">
                    {selected ? <CheckSquare className="h-4 w-4 text-sky-600" /> : <Square className="h-4 w-4 text-slate-300" />}
                    <span><span className="block text-xs font-semibold text-slate-800">{patientName(patient)}</span><span className="mt-1 block text-[11px] text-slate-400">{patient.phone} · {patient.nationalId || 'بدون کد ملی'}</span></span>
                  </button>;
                }) : <p className="p-4 text-center text-xs text-slate-400">بیماری با این خدمت و بازه زمانی پیدا نشد.</p>}
              </div>
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div><h4 className="text-sm font-bold text-slate-900">متن پیامک</h4><p className="mt-1 text-xs text-slate-500">متن را بنویسید یا از قالب‌های ذخیره‌شده استفاده کنید.</p></div>
          <span className="text-[10px] text-slate-400">{message.length} کاراکتر</span>
        </div>
        {templates.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {templates.map((template) => <div key={template.id} className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 pl-1 pr-2 py-1">
              <button type="button" onClick={() => applyTemplate(template)} className="text-xs font-medium text-slate-700 hover:text-sky-700">{template.title}</button>
              <button type="button" onClick={() => editTemplate(template)} title="ویرایش قالب" className="rounded p-1 text-slate-400 hover:bg-white hover:text-sky-700"><Pencil className="h-3 w-3" /></button>
              <button type="button" onClick={() => deleteTemplate(template.id)} title="حذف قالب" className="rounded p-1 text-slate-400 hover:bg-white hover:text-rose-600"><Trash2 className="h-3 w-3" /></button>
            </div>)}
          </div>
        )}
        <textarea value={message} onChange={(event) => setMessage(event.target.value)} rows={5} placeholder="متن پیامک را اینجا بنویسید..." className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-7 outline-none transition-colors focus:border-sky-500 focus:bg-white" />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <span className="text-[11px] text-slate-400">{mode === 'single' ? (selectedSinglePatient ? '۱ گیرنده انتخاب شده' : 'گیرنده‌ای انتخاب نشده') : `${selectedGroupIds.length} گیرنده انتخاب شده`}</span>
          <button type="button" disabled={sending} onClick={send} className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {sending ? 'در حال ارسال...' : 'ارسال پیامک'}
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2"><FileText className="h-4 w-4 text-sky-600" /><div><h4 className="text-sm font-bold text-slate-900">پیام‌های آماده</h4><p className="mt-1 text-xs text-slate-500">قالب‌های پرکاربرد را ذخیره کنید تا در ارسال‌های بعدی سریع انتخاب شوند.</p></div></div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <input value={templateTitle} onChange={(event) => setTemplateTitle(event.target.value)} placeholder="عنوان قالب" className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs outline-none focus:border-sky-500" />
          <textarea value={templateText} onChange={(event) => setTemplateText(event.target.value)} rows={2} placeholder="متن پیام آماده" className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs outline-none focus:border-sky-500 md:col-span-2" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={saveTemplate} className="flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-900"><Save className="h-4 w-4" /> {editingTemplateId ? 'ذخیره ویرایش' : 'ذخیره قالب'}</button>
          {editingTemplateId && <button type="button" onClick={() => { setEditingTemplateId(null); setTemplateTitle(''); setTemplateText(''); }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs text-slate-600">انصراف</button>}
        </div>
      </section>
    </div>
  );
};
