import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export function getPasswordRules(password = '') {
  return [
    { key: 'length', label: 'At least 8 characters', met: password.length >= 8 },
    { key: 'upper', label: 'One uppercase letter (A–Z)', met: /[A-Z]/.test(password) },
    { key: 'lower', label: 'One lowercase letter (a–z)', met: /[a-z]/.test(password) },
    { key: 'number', label: 'One number (0–9)', met: /\d/.test(password) },
    { key: 'special', label: 'One special character (!@#$...)', met: /[^A-Za-z0-9]/.test(password) },
  ];
}

export function validatePassword(password = '') {
  const rules = getPasswordRules(password);
  const missing = rules.filter((r) => !r.met).map((r) => r.label.toLowerCase());

  if (missing.length === 0) {
    return { isValid: true, message: '' };
  }

  return {
    isValid: false,
    message: `Please strengthen your password. It must include: ${missing.join(', ')}.`,
  };
}

export function evaluatePasswordStrength(password) {
  if (!password) return { level: 'none', label: '', percent: 0, barClass: '', textClass: '' };

  const rules = getPasswordRules(password);
  const score = rules.filter((r) => r.met).length;

  if (score <= 2) {
    return {
      level: 'weak',
      label: 'Weak',
      percent: 33,
      barClass: 'bg-gradient-to-r from-rose-500 to-red-500',
      textClass: 'text-rose-600 bg-rose-50 border-rose-200',
    };
  }
  if (score <= 4) {
    return {
      level: 'medium',
      label: 'Medium',
      percent: 68,
      barClass: 'bg-gradient-to-r from-amber-400 to-orange-500',
      textClass: 'text-amber-700 bg-amber-50 border-amber-200',
    };
  }
  return {
    level: 'strong',
    label: 'Strong',
    percent: 100,
    barClass: 'bg-gradient-to-r from-emerald-500 to-teal-500',
    textClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  };
}

export default function PasswordStrengthBar({ password }) {
  if (!password || password.length === 0) return null;

  const info = evaluatePasswordStrength(password);
  const rules = getPasswordRules(password);

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        className="mt-2 space-y-2"
      >
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-600 font-semibold">Password Strength</span>
          <span className={`px-2.5 py-0.5 rounded-full border font-bold ${info.textClass}`}>
            {info.label}
          </span>
        </div>

        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden border border-slate-200/80">
          <motion.div
            className={`h-full rounded-full ${info.barClass}`}
            initial={{ width: 0 }}
            animate={{ width: `${info.percent}%` }}
            transition={{ duration: 0.25 }}
          />
        </div>

        {/* Live Requirement Checklist */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
          {rules.map((rule) => (
            <div
              key={rule.key}
              className={`flex items-center gap-1.5 text-[11px] font-semibold transition-colors ${
                rule.met ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-extrabold shrink-0 ${
                  rule.met
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-200/80 text-slate-500'
                }`}
              >
                {rule.met ? '✓' : '•'}
              </span>
              <span>{rule.label}</span>
            </div>
          ))}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}