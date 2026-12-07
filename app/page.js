'use client';

import React, { useState, useMemo } from 'react';
import { Clock, Info } from 'lucide-react';

// 2026 Calendar and Tax Configuration - Verified against official sources
const COUNTRY_CONFIG = {
  EE: {
    name: 'Estonia',
    flag: '🇪🇪',
    // 2026 Calendar
    publicHolidays: 12, // New Year, Independence Day, Good Friday, Easter Sunday, Spring Day, Pentecost, Victory Day, Midsummer Day, Independence Restoration Day, Christmas Eve, Christmas Day, Boxing Day
    weekdayHolidays: 9, // 2026: Easter Sunday, Pentecost (Sun) and 26 Dec (Sat) fall on weekends
    minVacation: 28, // Calendar days (includes weekends) = ~20 working days
    vacationWorkingDays: 20, // Actual working days of vacation
    // 2026 Tax Rates
    incomeTax: 0.22,
    basicExemption: 700, // €700/month fixed from 2026
    employeeUnemployment: 0.016,
    pension: 0.02, // Default 2%, can be 4% or 6%
    // Employer rates
    employerSocialTax: 0.33,
    employerUnemployment: 0.008,
  },
  LV: {
    name: 'Latvia',
    flag: '🇱🇻',
    // 2026 Calendar
    publicHolidays: 15, // Incl. Easter Sunday, Mother's Day, Pentecost (always Sundays)
    weekdayHolidays: 11, // 2026: 1 Jan, 3 Apr, 6 Apr, 1 May, 4 May, 23 Jun, 24 Jun, 18 Nov, 24 Dec, 25 Dec, 31 Dec
    minVacation: 20, // Working days minimum
    vacationWorkingDays: 20,
    // 2026 Tax Rates
    incomeTax: 0.255, // 25.5% up to €105,300, 33% above
    basicExemption: 550, // €550/month from 2026
    employeeSSC: 0.105,
    // Employer rates
    employerSocialTax: 0.2359,
  },
  LT: {
    name: 'Lithuania',
    flag: '🇱🇹',
    // 2026 Calendar
    publicHolidays: 16,
    weekdayHolidays: 10, // 2026: 1 Jan, 16 Feb, 11 Mar, 6 Apr, 1 May, 24 Jun, 6 Jul, 2 Nov, 24 Dec, 25 Dec
    minVacation: 20, // Working days minimum
    vacationWorkingDays: 20,
    // 2026 Tax Rates
    incomeTax: 0.20, // 20% standard rate; 25% / 32% apply only to high annual income (not modelled)
    basicExemption: 747, // Max NPD 2026, reduced by formula above minimum wage
    npdMinWage: 1153, // 2026 minimum monthly wage (MMA)
    npdCoefficient: 0.49,
    employeeSSC: 0.195, // Includes 6.98% health insurance
    // Employer rates (much lower than EE/LV)
    // 1.77% total = 1.45% Sodra + 0.16% Guarantee Fund + 0.16% Long-Term Employment Fund
    employerSocialTax: 0.0177,
  },
};

// 2026 is not a leap year: 365 days, of which 104 are weekend days (261 weekdays)
const YEAR_DAYS = 365;
const WEEKEND_DAYS = 104; // 52 weeks × 2 days

export default function HourlyWageConverter() {
  const [country, setCountry] = useState('EE');
  const [hourlyRate, setHourlyRate] = useState('15');
  const [hoursPerWeek, setHoursPerWeek] = useState('40');
  const [pensionRate, setPensionRate] = useState('0.02'); // Estonia only

  const config = COUNTRY_CONFIG[country];

  const calculations = useMemo(() => {
    const rate = parseFloat(hourlyRate) || 0;
    const hours = parseFloat(hoursPerWeek) || 0;
    const pension = pensionRate !== '' ? parseFloat(pensionRate) : 0.02;

    // Working time calculation
    // Only public holidays that fall on weekdays reduce working days
    // (weekend holidays are already inside WEEKEND_DAYS)
    const workingDays = YEAR_DAYS - WEEKEND_DAYS - config.weekdayHolidays - config.vacationWorkingDays;
    const hoursPerDay = hours / 5;
    const workingHours = workingDays * hoursPerDay;
    
    // Gross pay = pay for hours worked + vacation pay
    // Vacation pay is estimated at the regular daily rate (average pay) for each vacation working day
    const dailyRate = rate * hoursPerDay;
    const workedPay = rate * workingHours;
    const vacationPay = dailyRate * config.vacationWorkingDays;
    const annualGross = workedPay + vacationPay;
    const monthlyGross = annualGross / 12;

    // Net calculation (employee take-home)
    let netMonthly = 0;
    let deductions = {};

    if (country === 'EE') {
      // Estonia: unemployment and pension are deducted first,
      // then income tax on (gross - unemployment - pension - exemption)
      const unemployment = monthlyGross * config.employeeUnemployment;
      const pensionContrib = monthlyGross * pension;
      const taxableIncome = Math.max(0, monthlyGross - unemployment - pensionContrib - config.basicExemption);
      const incomeTax = taxableIncome * config.incomeTax;
      
      netMonthly = monthlyGross - incomeTax - unemployment - pensionContrib;
      deductions = {
        incomeTax,
        unemployment,
        pension: pensionContrib,
        total: incomeTax + unemployment + pensionContrib,
      };
    } else if (country === 'LV') {
      // Latvia: Social contributions first, then income tax on (gross - SSC - exemption)
      const socialContrib = monthlyGross * config.employeeSSC;
      const taxableIncome = Math.max(0, monthlyGross - socialContrib - config.basicExemption);
      const incomeTax = taxableIncome * config.incomeTax;
      
      netMonthly = monthlyGross - incomeTax - socialContrib;
      deductions = {
        incomeTax,
        socialContrib,
        total: incomeTax + socialContrib,
      };
    } else {
      // Lithuania: social contributions (19.5%) and income tax (20%) are BOTH calculated from gross.
      // Income tax base = gross - NPD (social contributions are not deductible)
      const socialContrib = monthlyGross * config.employeeSSC;
      // 2026 NPD formula: €747 - 0.49 × (monthly gross - €1,153), max €747, min €0
      const npd = Math.min(
        monthlyGross,
        Math.max(0, Math.min(
          config.basicExemption,
          config.basicExemption - config.npdCoefficient * (monthlyGross - config.npdMinWage)
        ))
      );
      const taxableIncome = Math.max(0, monthlyGross - npd);
      const incomeTax = taxableIncome * config.incomeTax;
      
      netMonthly = monthlyGross - incomeTax - socialContrib;
      deductions = {
        incomeTax,
        socialContrib,
        npd,
        total: incomeTax + socialContrib,
      };
    }

    const netAnnual = netMonthly * 12;
    const totalDeductions = annualGross - netAnnual;

    // Employer cost
    let employerRate = config.employerSocialTax;
    if (country === 'EE') {
      employerRate += config.employerUnemployment;
    }
    const monthlyEmployerCost = monthlyGross * (1 + employerRate);
    const annualEmployerCost = annualGross * (1 + employerRate);

    return {
      workingDays,
      workingHours,
      hoursPerDay,
      dailyRate,
      workedPay,
      vacationPay,
      monthlyGross,
      annualGross,
      netMonthly,
      netAnnual,
      totalDeductions,
      deductions,
      employerRate,
      monthlyEmployerCost,
      annualEmployerCost,
    };
  }, [hourlyRate, hoursPerWeek, country, config, pensionRate]);

  const formatCurrency = (value) => {
    return `€${value.toLocaleString('en-US', { 
      minimumFractionDigits: 2, 
      maximumFractionDigits: 2 
    })}`;
  };

  const SimpleRow = ({ label, value, info }) => (
    <div className="flex justify-between items-center py-3 px-4 hover:bg-slate-50 rounded">
      <div>
        <div className="text-sm text-slate-700">{label}</div>
        {info && <div className="text-xs text-slate-500 mt-0.5">{info}</div>}
      </div>
      <div className="font-mono text-slate-800">{value}</div>
    </div>
  );

  const SummaryCard = ({ title, monthly, annual, bgColor, borderColor, note }) => (
    <div className={`${bgColor} rounded-lg p-6 text-white ${borderColor || ''}`}>
      <div className="text-xs uppercase tracking-wider opacity-80 mb-3">{title}</div>
      <div className="space-y-2">
        <div>
          <div className="text-xs opacity-70">Monthly</div>
          <div className="text-2xl font-light">{formatCurrency(monthly)}</div>
        </div>
        <div className="pt-2 border-t border-white/20">
          <div className="text-xs opacity-70">Annual</div>
          <div className="text-2xl font-light">{formatCurrency(annual)}</div>
        </div>
      </div>
      {note && <div className="text-xs opacity-70 mt-3">{note}</div>}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 md:p-10">
          <div className="mb-8 pb-6 border-b border-slate-200">
            <div className="flex items-center gap-3 mb-3">
              <Clock className="w-7 h-7 text-red-600" />
              <h1 className="text-3xl font-light text-slate-800">
                Hourly Wage Converter
              </h1>
            </div>
            <p className="text-slate-600 text-sm">
              Convert hourly rate to annual salary for {config.name} (2026 calendar & tax rates)
            </p>
          </div>

          <div className="mb-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Country
                </label>
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-4 py-2.5 border border-slate-300 rounded bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  {Object.entries(COUNTRY_CONFIG).map(([code, cfg]) => (
                    <option key={code} value={code}>
                      {cfg.flag} {cfg.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Hourly Rate (€)
                </label>
                <input
                  type="number"
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                  placeholder="15"
                  step="0.5"
                  min="0"
                  className="w-full px-4 py-2.5 border border-slate-300 rounded bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Hours per Week
                </label>
                <input
                  type="number"
                  value={hoursPerWeek}
                  onChange={(e) => setHoursPerWeek(e.target.value)}
                  placeholder="40"
                  min="1"
                  max="60"
                  className="w-full px-4 py-2.5 border border-slate-300 rounded bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            {country === 'EE' && (
              <div className="mt-4">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Pension Pillar II Rate (Estonia only)
                </label>
                <div className="grid grid-cols-4 gap-2 max-w-md">
                  {[
                    { value: '0', label: '0%' },
                    { value: '0.02', label: '2%' },
                    { value: '0.04', label: '4%' },
                    { value: '0.06', label: '6%' },
                  ].map(({ value, label }) => (
                    <button
                      key={value}
                      onClick={() => setPensionRate(value)}
                      className={`px-4 py-2 rounded text-sm font-medium transition-all ${
                        pensionRate === value
                          ? 'bg-red-600 text-white'
                          : 'bg-white text-slate-700 border border-slate-300 hover:border-red-400'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mb-8 bg-slate-50 rounded-lg p-5 border border-slate-200">
            <h3 className="text-sm font-semibold text-slate-800 mb-3 uppercase tracking-wider">
              2026 Calendar for {config.name}
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
              <div>
                <div className="text-slate-600">Calendar Days</div>
                <div className="text-lg font-semibold text-slate-800">{YEAR_DAYS}</div>
              </div>
              <div>
                <div className="text-slate-600">Weekend Days</div>
                <div className="text-lg font-semibold text-slate-800">{WEEKEND_DAYS}</div>
              </div>
              <div>
                <div className="text-slate-600">Holidays on Weekdays</div>
                <div className="text-lg font-semibold text-slate-800">{config.weekdayHolidays}</div>
                <div className="text-xs text-slate-500">of {config.publicHolidays} public holidays</div>
              </div>
              <div>
                <div className="text-slate-600">Vacation Days</div>
                <div className="text-lg font-semibold text-slate-800">{config.vacationWorkingDays}</div>
              </div>
              <div>
                <div className="text-slate-600">Working Days</div>
                <div className="text-lg font-semibold text-red-600">{calculations.workingDays}</div>
              </div>
            </div>
          </div>

          <div className="space-y-1 mb-8">
            <h3 className="text-lg font-medium text-slate-800 mb-4">Working Time</h3>
            <SimpleRow 
              label="Working Days per Year" 
              value={calculations.workingDays.toFixed(0)}
              info="After weekends, weekday public holidays, and vacation"
            />
            <SimpleRow 
              label="Working Hours per Year" 
              value={calculations.workingHours.toFixed(0)}
              info={`${calculations.hoursPerDay.toFixed(1)} hours/day × ${calculations.workingDays} days`}
            />
            <SimpleRow 
              label="Daily Rate" 
              value={formatCurrency(calculations.dailyRate)}
              info={`€${parseFloat(hourlyRate) || 0}/hour × ${calculations.hoursPerDay.toFixed(1)} hours/day`}
            />
            <SimpleRow 
              label="Pay for Hours Worked (annual)" 
              value={formatCurrency(calculations.workedPay)}
              info={`€${parseFloat(hourlyRate) || 0}/hour × ${calculations.workingHours.toFixed(0)} hours`}
            />
            <SimpleRow 
              label="Vacation Pay (annual, estimate)" 
              value={formatCurrency(calculations.vacationPay)}
              info={`${config.vacationWorkingDays} vacation days × ${formatCurrency(calculations.dailyRate)} daily rate`}
            />
          </div>

          <div className="mb-8">
            <h3 className="text-lg font-medium text-slate-800 mb-4">Compensation Summary</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <SummaryCard 
                title="Gross Pay (incl. vacation pay)"
                monthly={calculations.monthlyGross}
                annual={calculations.annualGross}
                bgColor="bg-slate-800"
                borderColor="border-l-4 border-red-600"
              />
              <SummaryCard 
                title="Taxes & Deductions"
                monthly={calculations.totalDeductions / 12}
                annual={calculations.totalDeductions}
                bgColor="bg-slate-700"
                note={country === 'EE' 
                  ? "Income tax, pension, unemployment" 
                  : country === 'LV'
                  ? "Income tax, social contributions"
                  : "Income tax (20%), social (19.5%)"
                }
              />
              <SummaryCard 
                title="Net Income"
                monthly={calculations.netMonthly}
                annual={calculations.netAnnual}
                bgColor="bg-green-700"
              />
            </div>
          </div>

          {/* Deduction Breakdown */}
          <div className="mb-8 bg-slate-50 rounded-lg p-5 border border-slate-200">
            <h3 className="text-sm font-semibold text-slate-800 mb-3 uppercase tracking-wider flex items-center gap-2">
              <Info className="w-4 h-4" />
              Monthly Deduction Breakdown
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <div className="text-slate-600">Income Tax</div>
                <div className="text-lg font-semibold text-slate-800">
                  {formatCurrency(calculations.deductions.incomeTax || 0)}
                </div>
                <div className="text-xs text-slate-500">
                  {(config.incomeTax * 100).toFixed(1)}% rate
                </div>
              </div>
              {country === 'EE' && (
                <>
                  <div>
                    <div className="text-slate-600">Unemployment</div>
                    <div className="text-lg font-semibold text-slate-800">
                      {formatCurrency(calculations.deductions.unemployment || 0)}
                    </div>
                    <div className="text-xs text-slate-500">1.6%</div>
                  </div>
                  <div>
                    <div className="text-slate-600">Pension II</div>
                    <div className="text-lg font-semibold text-slate-800">
                      {formatCurrency(calculations.deductions.pension || 0)}
                    </div>
                    <div className="text-xs text-slate-500">
                      {(parseFloat(pensionRate) * 100).toFixed(0)}%
                    </div>
                  </div>
                </>
              )}
              {(country === 'LV' || country === 'LT') && (
                <div>
                  <div className="text-slate-600">Social Security</div>
                  <div className="text-lg font-semibold text-slate-800">
                    {formatCurrency(calculations.deductions.socialContrib || 0)}
                  </div>
                  <div className="text-xs text-slate-500">
                    {(config.employeeSSC * 100).toFixed(1)}%
                  </div>
                </div>
              )}
              <div>
                <div className="text-slate-600">Tax-Free Allowance</div>
                <div className="text-lg font-semibold text-slate-800">
                  {formatCurrency(country === 'LT' 
                    ? (calculations.deductions.npd || 0)
                    : config.basicExemption
                  )}
                </div>
                <div className="text-xs text-slate-500">per month</div>
              </div>
            </div>
          </div>

          {/* Employer Cost */}
          <div className="bg-blue-50 rounded-lg p-5 border border-blue-200">
            <h3 className="text-sm font-semibold text-blue-800 mb-3 uppercase tracking-wider">
              Total Employer Cost
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <div className="text-blue-600 text-sm">Monthly</div>
                <div className="text-2xl font-light text-blue-900">
                  {formatCurrency(calculations.monthlyEmployerCost)}
                </div>
              </div>
              <div>
                <div className="text-blue-600 text-sm">Annual</div>
                <div className="text-2xl font-light text-blue-900">
                  {formatCurrency(calculations.annualEmployerCost)}
                </div>
              </div>
              <div>
                <div className="text-blue-600 text-sm">Employer Tax Rate</div>
                <div className="text-2xl font-light text-blue-900">
                  {(calculations.employerRate * 100).toFixed(2)}%
                </div>
                <div className="text-xs text-blue-600">
                  {country === 'EE' && "33% social + 0.8% unemployment"}
                  {country === 'LV' && "23.59% social contributions"}
                  {country === 'LT' && "1.77% incl. 0.32% funds"}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200">
            <p className="text-xs text-slate-500 text-center">
              Calculations based on 2026 calendar with {config.weekdayHolidays} public holidays falling on weekdays 
              and {config.vacationWorkingDays} vacation days for {config.name}. 
              Gross pay includes vacation pay, estimated at the regular daily rate. 
              Tax calculations use standard employee rates. 
              {country === 'EE' && ' Does not account for shortened pre-holiday working days.'}
              {country === 'LT' && ' NPD calculated using 2026 formula.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
