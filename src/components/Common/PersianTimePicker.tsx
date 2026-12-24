import React, { useState } from 'react';
import { Clock } from 'lucide-react';

interface PersianTimePickerProps {
  value: string;
  onChange: (time: string) => void;
  label?: string;
  placeholder?: string;
}

const toPersianDigits = (value: string) => value.replace(/\d/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);

export const PersianTimePicker: React.FC<PersianTimePickerProps> = ({
  value,
  onChange,
  label = 'ساعت مراجعه:',
  placeholder = 'انتخاب ساعت',
}) => {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'hour' | 'minute'>('hour');
  const [hour, setHour] = useState(10);
  const [minute, setMinute] = useState(0);
  const [period, setPeriod] = useState<'am' | 'pm'>('am');

  const openPicker = () => {
    if (value) {
      const [hours, minutes] = value.split(':').map(Number);
      setHour(hours % 12 || 12);
      setMinute(minutes || 0);
      setPeriod(hours >= 12 ? 'pm' : 'am');
    } else {
      setHour(10);
      setMinute(0);
      setPeriod('am');
    }
    setStep('hour');
    setOpen((current) => !current);
  };

  const selectHour = (selectedHour: number) => {
    setHour(selectedHour);
    setStep('minute');
  };

  const selectMinute = (minute: number) => {
    const hour24 = (hour % 12) + (period === 'pm' ? 12 : 0);
    setMinute(minute);
    onChange(`${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
    setOpen(false);
  };

  const displayValue = value
    ? toPersianDigits(value)
    : '';

  return (
    <div className="relative" dir="rtl">
      {label && <label className="block text-slate-600 mb-1 font-medium">{label}</label>}
      <button
        type="button"
        onClick={openPicker}
        aria-expanded={open}
        className="w-full flex items-center justify-between px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-right hover:bg-white hover:border-sky-400 focus:outline-none focus:border-sky-500"
      >
        <span className={value ? 'font-medium text-slate-800 tabular-nums' : 'text-slate-400'}>
          {displayValue || placeholder}
        </span>
        <Clock className="w-4 h-4 text-slate-400" />
      </button>

      {open && (
        <div className="absolute z-30 top-full right-0 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-700">انتخاب زمان مراجعه</span>
            <button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-400 hover:text-slate-700">بستن</button>
          </div>

          <div className="flex items-center justify-center gap-2 mb-4">
            <button
              type="button"
              onClick={() => setStep('hour')}
              className={`rounded-lg px-3 py-1.5 text-sm font-bold ${step === 'hour' ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600'}`}
            >
              {toPersianDigits(String(hour).padStart(2, '0'))}
            </button>
            <span className="font-bold text-slate-400">:</span>
            <button
              type="button"
              onClick={() => setStep('minute')}
              className={`rounded-lg px-3 py-1.5 text-sm font-bold ${step === 'minute' ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600'}`}
            >
              {toPersianDigits(String(minute).padStart(2, '0'))}
            </button>
            <div className="flex gap-1 mr-2">
              <button type="button" onClick={() => setPeriod('am')} className={`px-2 py-1 rounded-md text-[10px] ${period === 'am' ? 'bg-sky-50 text-sky-700 font-bold' : 'text-slate-400'}`}>ق.ظ</button>
              <button type="button" onClick={() => setPeriod('pm')} className={`px-2 py-1 rounded-md text-[10px] ${period === 'pm' ? 'bg-sky-50 text-sky-700 font-bold' : 'text-slate-400'}`}>ب.ظ</button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2" aria-label={step === 'hour' ? 'انتخاب ساعت' : 'انتخاب دقیقه'}>
            {step === 'hour'
              ? Array.from({ length: 12 }, (_, index) => index + 1).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => selectHour(item)}
                    className={`h-11 rounded-xl text-sm font-semibold transition-colors ${hour === item ? 'bg-sky-600 text-white' : 'bg-slate-50 text-slate-700 hover:bg-sky-50 hover:text-sky-700'}`}
                  >
                    {toPersianDigits(String(item).padStart(2, '0'))}
                  </button>
                ))
              : Array.from({ length: 12 }, (_, index) => index * 5).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => selectMinute(item)}
                    className="h-11 rounded-xl bg-slate-50 text-sm font-semibold text-slate-700 transition-colors hover:bg-sky-50 hover:text-sky-700"
                  >
                    {toPersianDigits(String(item).padStart(2, '0'))}
                  </button>
                ))}
          </div>

          <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100">
            <span className="text-[10px] text-slate-400">{step === 'hour' ? 'ابتدا ساعت را انتخاب کنید' : 'سپس دقیقه را انتخاب کنید'}</span>
            <button type="button" onClick={() => setStep(step === 'hour' ? 'minute' : 'hour')} className="text-xs text-sky-700 font-semibold">
              {step === 'hour' ? 'انتخاب دقیقه' : 'تغییر ساعت'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
