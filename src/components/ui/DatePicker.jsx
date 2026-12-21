"use client";

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function pad2(n) {
    return String(n).padStart(2, '0');
}

function parseDateValue(val) {
    if (!val || typeof val !== 'string') return null;
    const m = val.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const year = Number(m[1]);
    const month = Number(m[2]) - 1;
    const day = Number(m[3]);
    if (month < 0 || month > 11 || day < 1 || day > 31) return null;
    return { year, month, day };
}

function parseMonthValue(val) {
    if (!val || typeof val !== 'string') return null;
    const m = val.match(/^(\d{4})-(\d{2})/);
    if (!m) return null;
    const year = Number(m[1]);
    const month = Number(m[2]) - 1;
    if (month < 0 || month > 11) return null;
    return { year, month };
}

function toDateStr(year, month, day) {
    return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

function toMonthStr(year, month) {
    return `${year}-${pad2(month + 1)}`;
}

function formatDisplay(value, mode) {
    if (!value) return '';
    if (mode === 'month') {
        const parsed = parseMonthValue(value);
        if (!parsed) return value;
        return `${MONTHS_FULL[parsed.month]} ${parsed.year}`;
    }
    const parsed = parseDateValue(value);
    if (!parsed) return value;
    return `${parsed.day} ${MONTHS_SHORT[parsed.month]} ${parsed.year}`;
}

export default function DatePicker({
    mode = 'date',
    value = '',
    onChange,
    name = '',
    label = '',
    placeholder,
    min = '',
    max = '',
    required = false,
    disabled = false,
    error = '',
    helperText = '',
    compact = false,
    align = 'left',
    className = ''
}) {
    const today = useMemo(() => {
        const d = new Date();
        return { year: d.getFullYear(), month: d.getMonth(), day: d.getDate() };
    }, []);

    const todayStr = toDateStr(today.year, today.month, today.day);
    const thisMonthStr = toMonthStr(today.year, today.month);

    const parsedSelected = mode === 'month' ? parseMonthValue(value) : parseDateValue(value);

    const [open, setOpen] = useState(false);
    const [openUp, setOpenUp] = useState(false);
    const [viewYear, setViewYear] = useState(() => parsedSelected?.year ?? today.year);
    const [viewMonth, setViewMonth] = useState(() => parsedSelected?.month ?? today.month);

    const containerRef = useRef(null);

    const handleToggle = () => {
        if (disabled) return;
        if (!open) {
            const target = mode === 'month' ? parseMonthValue(value) : parseDateValue(value);
            if (target) {
                setViewYear(target.year);
                setViewMonth(target.month);
            } else {
                setViewYear(today.year);
                setViewMonth(today.month);
            }
            if (containerRef.current && typeof window !== 'undefined') {
                const rect = containerRef.current.getBoundingClientRect();
                const spaceBelow = window.innerHeight - rect.bottom;
                setOpenUp(spaceBelow < 340 && rect.top > 340);
            }
            setOpen(true);
        } else {
            setOpen(false);
        }
    };

    // Close on outside click or Escape
    useEffect(() => {
        if (!open) return;
        const onDocClick = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onDocClick);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onDocClick);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    const emitChange = (nextVal) => {
        if (typeof onChange === 'function') {
            onChange({ target: { name, value: nextVal } });
        }
    };

    const isDateDisabled = (dateStr) => {
        if (min && dateStr < min) return true;
        if (max && dateStr > max) return true;
        return false;
    };

    const isMonthDisabled = (monthStr) => {
        if (min && monthStr < min.slice(0, 7)) return true;
        if (max && monthStr > max.slice(0, 7)) return true;
        return false;
    };

    // Calendar grid cells (42 cells = 6 rows x 7 cols)
    const calendarDays = useMemo(() => {
        if (mode !== 'date') return [];
        const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const prevMonthDate = new Date(viewYear, viewMonth, 0);
        const daysInPrevMonth = prevMonthDate.getDate();
        const prevYear = prevMonthDate.getFullYear();
        const prevMonth = prevMonthDate.getMonth();

        const nextMonthDate = new Date(viewYear, viewMonth + 1, 1);
        const nextYear = nextMonthDate.getFullYear();
        const nextMonth = nextMonthDate.getMonth();

        const cells = [];

        for (let i = firstDayOfWeek - 1; i >= 0; i--) {
            const d = daysInPrevMonth - i;
            cells.push({
                year: prevYear,
                month: prevMonth,
                day: d,
                dateStr: toDateStr(prevYear, prevMonth, d),
                inCurrentMonth: false
            });
        }

        for (let d = 1; d <= daysInMonth; d++) {
            cells.push({
                year: viewYear,
                month: viewMonth,
                day: d,
                dateStr: toDateStr(viewYear, viewMonth, d),
                inCurrentMonth: true
            });
        }

        let nextDay = 1;
        while (cells.length < 42) {
            cells.push({
                year: nextYear,
                month: nextMonth,
                day: nextDay,
                dateStr: toDateStr(nextYear, nextMonth, nextDay),
                inCurrentMonth: false
            });
            nextDay += 1;
        }

        return cells;
    }, [mode, viewYear, viewMonth]);

    // Year options (1940 to currentYear + 10)
    const yearOptions = useMemo(() => {
        const minY = min ? Math.min(1940, Number(min.slice(0, 4)) || 1940) : 1940;
        const maxY = max ? Math.max(today.year + 10, Number(max.slice(0, 4)) || today.year + 10) : today.year + 10;
        const years = [];
        for (let y = maxY; y >= minY; y--) {
            years.push(y);
        }
        return years;
    }, [min, max, today.year]);

    const goPrevMonth = () => {
        if (viewMonth === 0) {
            setViewMonth(11);
            setViewYear((y) => y - 1);
        } else {
            setViewMonth((m) => m - 1);
        }
    };

    const goNextMonth = () => {
        if (viewMonth === 11) {
            setViewMonth(0);
            setViewYear((y) => y + 1);
        } else {
            setViewMonth((m) => m + 1);
        }
    };

    const displayValue = formatDisplay(value, mode);
    const defaultPlaceholder = placeholder || (mode === 'month' ? 'Select month' : 'Select date');

    const borderClass = error
        ? 'border-red-500/80 ring-1 ring-red-500/30'
        : open
        ? 'border-primary ring-2 ring-primary/30'
        : 'border-white/10 hover:border-white/25';

    return (
        <div ref={containerRef} className={`relative w-full ${className}`}>
            {label && (
                <label className="block text-xs sm:text-sm font-medium text-text-muted mb-1 sm:mb-1.5">
                    {label}
                </label>
            )}

            {/* Trigger Button */}
            <div className="relative">
                <button
                    type="button"
                    disabled={disabled}
                    onClick={handleToggle}
                    className={`w-full flex items-center justify-between gap-2 bg-surface-highlight border rounded-xl sm:rounded-lg text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        compact ? 'px-3 py-2 text-xs sm:text-sm' : 'px-3.5 py-2.5 text-sm'
                    } ${borderClass}`}
                >
                    <span className="flex items-center gap-2.5 min-w-0">
                        <CalendarIcon className="w-4 h-4 text-primary shrink-0" />
                        <span className={`truncate ${displayValue ? 'text-white font-medium' : 'text-text-muted/60'}`}>
                            {displayValue || defaultPlaceholder}
                        </span>
                    </span>
                    {!required && displayValue && !disabled && (
                        <span
                            role="button"
                            tabIndex={-1}
                            onClick={(e) => {
                                e.stopPropagation();
                                emitChange('');
                            }}
                            title="Clear"
                            className="p-0.5 rounded-md text-text-muted hover:text-white hover:bg-white/10 transition-colors shrink-0"
                        >
                            <X className="w-3.5 h-3.5" />
                        </span>
                    )}
                </button>
            </div>

            {error ? (
                <p className="mt-1 text-[11px] sm:text-xs text-red-400">{error}</p>
            ) : helperText ? (
                <p className="mt-1 text-[11px] sm:text-xs text-text-muted">{helperText}</p>
            ) : null}

            {/* Calendar Popover */}
            {open && (
                <div
                    className={`absolute z-50 ${openUp ? 'bottom-full mb-2' : 'top-full mt-2'} ${
                        align === 'right' ? 'right-0' : 'left-0'
                    } w-[300px] sm:w-[320px] rounded-2xl bg-[#1b1b1f]/95 backdrop-blur-xl border border-white/15 shadow-2xl shadow-black/70 p-4 select-none`}
                >
                    {mode === 'date' ? (
                        <>
                            {/* Header: Prev / Month & Year Dropdowns / Next */}
                            <div className="flex items-center justify-between gap-1.5 mb-3">
                                <button
                                    type="button"
                                    onClick={goPrevMonth}
                                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-text-muted hover:text-white transition-colors cursor-pointer"
                                    aria-label="Previous month"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>

                                <div className="flex items-center gap-1.5 flex-1 justify-center">
                                    <select
                                        value={viewMonth}
                                        onChange={(e) => setViewMonth(Number(e.target.value))}
                                        aria-label="Select month"
                                        className="bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg px-2 py-1 text-xs font-semibold text-white outline-none focus:border-primary cursor-pointer"
                                    >
                                        {MONTHS_SHORT.map((mName, idx) => (
                                            <option key={mName} value={idx} className="bg-[#1b1b1f] text-white">
                                                {mName}
                                            </option>
                                        ))}
                                    </select>
                                    <select
                                        value={viewYear}
                                        onChange={(e) => setViewYear(Number(e.target.value))}
                                        aria-label="Select year"
                                        className="bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg px-2 py-1 text-xs font-semibold text-white outline-none focus:border-primary cursor-pointer"
                                    >
                                        {yearOptions.map((y) => (
                                            <option key={y} value={y} className="bg-[#1b1b1f] text-white">
                                                {y}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <button
                                    type="button"
                                    onClick={goNextMonth}
                                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-text-muted hover:text-white transition-colors cursor-pointer"
                                    aria-label="Next month"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>

                            {/* Weekday Header */}
                            <div className="grid grid-cols-7 gap-1 mb-1.5">
                                {WEEKDAYS.map((wd) => (
                                    <div
                                        key={wd}
                                        className="text-center text-[11px] font-semibold text-text-muted/80 py-1"
                                    >
                                        {wd}
                                    </div>
                                ))}
                            </div>

                            {/* Days Grid */}
                            <div className="grid grid-cols-7 gap-1">
                                {calendarDays.map((cell) => {
                                    const isSelected = value && value.slice(0, 10) === cell.dateStr;
                                    const isToday = cell.dateStr === todayStr;
                                    const dayDisabled = isDateDisabled(cell.dateStr);

                                    return (
                                        <button
                                            key={cell.dateStr}
                                            type="button"
                                            disabled={dayDisabled}
                                            onClick={() => {
                                                emitChange(cell.dateStr);
                                                setOpen(false);
                                            }}
                                            className={`h-8 w-full rounded-lg text-xs font-medium flex items-center justify-center transition-all ${
                                                dayDisabled
                                                    ? 'text-white/15 cursor-not-allowed'
                                                    : isSelected
                                                    ? 'bg-primary text-[#171717] font-bold shadow-md shadow-primary/30 cursor-pointer'
                                                    : isToday
                                                    ? 'ring-1 ring-primary/70 text-primary bg-primary/10 hover:bg-primary/20 font-semibold cursor-pointer'
                                                    : cell.inCurrentMonth
                                                    ? 'text-white hover:bg-white/10 cursor-pointer'
                                                    : 'text-text-muted/40 hover:bg-white/5 hover:text-text-muted cursor-pointer'
                                            }`}
                                        >
                                            {cell.day}
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Footer Quick Actions */}
                            <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between">
                                <button
                                    type="button"
                                    disabled={isDateDisabled(todayStr)}
                                    onClick={() => {
                                        emitChange(todayStr);
                                        setViewYear(today.year);
                                        setViewMonth(today.month);
                                        setOpen(false);
                                    }}
                                    className="text-xs font-semibold text-primary hover:underline disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                >
                                    Today
                                </button>
                                {!required && value && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            emitChange('');
                                            setOpen(false);
                                        }}
                                        className="text-xs font-medium text-text-muted hover:text-white cursor-pointer"
                                    >
                                        Clear
                                    </button>
                                )}
                            </div>
                        </>
                    ) : (
                        <>
                            {/* Month Picker Mode */}
                            <div className="flex items-center justify-between mb-3">
                                <button
                                    type="button"
                                    onClick={() => setViewYear((y) => y - 1)}
                                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-text-muted hover:text-white transition-colors cursor-pointer"
                                    aria-label="Previous year"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                <span className="text-sm font-bold text-white">{viewYear}</span>
                                <button
                                    type="button"
                                    onClick={() => setViewYear((y) => y + 1)}
                                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-text-muted hover:text-white transition-colors cursor-pointer"
                                    aria-label="Next year"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                                {MONTHS_SHORT.map((mName, idx) => {
                                    const mStr = toMonthStr(viewYear, idx);
                                    const isSelected = value && value.slice(0, 7) === mStr;
                                    const isCurrent = mStr === thisMonthStr;
                                    const mDisabled = isMonthDisabled(mStr);

                                    return (
                                        <button
                                            key={mName}
                                            type="button"
                                            disabled={mDisabled}
                                            onClick={() => {
                                                emitChange(mStr);
                                                setOpen(false);
                                            }}
                                            className={`py-2.5 rounded-xl text-xs font-semibold transition-all ${
                                                mDisabled
                                                    ? 'text-white/15 cursor-not-allowed'
                                                    : isSelected
                                                    ? 'bg-primary text-[#171717] font-bold shadow-md shadow-primary/30 cursor-pointer'
                                                    : isCurrent
                                                    ? 'ring-1 ring-primary/60 text-primary bg-primary/10 hover:bg-primary/20 cursor-pointer'
                                                    : 'bg-white/[0.04] text-white hover:bg-white/10 cursor-pointer'
                                            }`}
                                        >
                                            {mName}
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between">
                                <button
                                    type="button"
                                    disabled={isMonthDisabled(thisMonthStr)}
                                    onClick={() => {
                                        emitChange(thisMonthStr);
                                        setViewYear(today.year);
                                        setOpen(false);
                                    }}
                                    className="text-xs font-semibold text-primary hover:underline disabled:opacity-40 cursor-pointer"
                                >
                                    This Month
                                </button>
                                {!required && value && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            emitChange('');
                                            setOpen(false);
                                        }}
                                        className="text-xs font-medium text-text-muted hover:text-white cursor-pointer"
                                    >
                                        Clear
                                    </button>
                                )}
                            </div>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
