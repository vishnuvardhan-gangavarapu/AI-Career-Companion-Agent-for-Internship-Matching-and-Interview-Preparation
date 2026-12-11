import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/AtsBuilderPage.css';
import api, { extractErrorMessage } from '../api/client';
import {
  AtsBuilderColorIcon,
  ResumeColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

const EMPTY_BUILDER_DATA = {
  full_name: '',
  email: '',
  phone: '',
  location: '',
  linkedin: '',
  github: '',
  portfolio: '',
  headline: '',
  summary: '',
  skills: [],
  soft_skills: [],
  education: [],
  experience: [],
  projects: [],
  certifications: [],
  custom_sections: [],
};

const cardVariants = {
  hidden: { opacity: 0, y: 16, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: 'spring', stiffness: 320, damping: 26 },
  },
};

function normalizeHref(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('http://') || s.startsWith('https://') || s.startsWith('mailto:')) return s;
  return `https://${s}`;
}

function getScoreBadge(score) {
  const num = Number(score) || 0;
  if (num >= 75) {
    return {
      badge: 'bg-emerald-50/95 border-emerald-200 text-emerald-800',
      label: 'Strong ATS Fit',
    };
  }
  if (num >= 50) {
    return {
      badge: 'bg-blue-50/95 border-blue-200 text-blue-800',
      label: 'Moderate — Needs Keyword Boost',
    };
  }
  return {
    badge: 'bg-amber-50/95 border-amber-200 text-amber-800',
    label: 'Needs Optimization',
  };
}

function hasAnyResumeContent(data) {
  if (!data) return false;
  const textFields = [
    data.full_name,
    data.email,
    data.phone,
    data.location,
    data.linkedin,
    data.github,
    data.portfolio,
    data.headline,
    data.summary,
  ];
  if (textFields.some((val) => String(val || '').trim().length > 0)) return true;
  if ((data.skills || []).length > 0 || (data.soft_skills || []).length > 0) return true;

  const hasNonEmptyObj = (arr) =>
    (arr || []).some((item) =>
      Object.values(item || {}).some((v) =>
        Array.isArray(v) ? v.length > 0 : String(v || '').trim().length > 0
      )
    );

  if (
    hasNonEmptyObj(data.education) ||
    hasNonEmptyObj(data.experience) ||
    hasNonEmptyObj(data.projects) ||
    hasNonEmptyObj(data.certifications)
  ) {
    return true;
  }

  if (
    (data.custom_sections || []).some(
      (sec) =>
        String(sec?.title || '').trim().length > 0 || hasNonEmptyObj(sec?.items || [])
    )
  ) {
    return true;
  }

  return false;
}

function LiquidGlassSelect({ value, onChange, placeholder, options }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const selectedObj = options.find((opt) => String(opt.value) === String(value));
  const currentLabel = selectedObj ? selectedObj.label : placeholder;

  return (
    <div className="relative w-full" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`ats-select-trigger flex items-center justify-between gap-2 cursor-pointer ${
          open ? 'ring-2 ring-blue-500/35 border-blue-400' : ''
        }`}
      >
        <span className="truncate text-left">{currentLabel}</span>
        <svg
          viewBox="0 0 20 20"
          className={`w-4 h-4 text-slate-700 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-blue-700' : ''
          }`}
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="ats-select-menu absolute left-0 right-0 mt-2 rounded-2xl p-1.5 z-50 max-h-72 overflow-y-auto space-y-1 min-w-[270px]"
          >
            {options.map((opt) => {
              const isSelected = String(opt.value) === String(value);
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-900 hover:bg-white/90 hover:text-blue-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <span className="shrink-0">✓</span>}
                  </div>
                  {opt.sub && (
                    <div
                      className={`text-[10.5px] font-semibold mt-0.5 truncate ${
                        isSelected ? 'text-blue-100' : 'text-slate-600'
                      }`}
                    >
                      {opt.sub}
                    </div>
                  )}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AtsScoreRing({ score = 0 }) {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  const size = 120;
  const strokeWidth = 10;
  const center = size / 2;
  const radius = center - strokeWidth - 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="ats-ring-capsule rounded-3xl p-3 flex items-center justify-center shrink-0">
      <div className="relative w-[120px] h-[120px] flex items-center justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="block -rotate-90 overflow-visible"
        >
          <defs>
            <linearGradient id="ats-score-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1D4ED8" />
              <stop offset="50%" stopColor="#0EA5E9" />
              <stop offset="100%" stopColor="#10B981" />
            </linearGradient>
          </defs>
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="rgba(226, 232, 240, 0.85)"
            strokeWidth={strokeWidth}
          />
          <motion.circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="url(#ats-score-grad)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-2xl font-extrabold bg-gradient-to-r from-blue-800 via-sky-600 to-emerald-700 bg-clip-text text-transparent leading-none">
            {clamped}%
          </span>
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 mt-1">
            ATS Score
          </span>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   MULTI-LAYOUT LIVE RESUME DOCUMENT PREVIEW (Clean Hyperlinks + Blank Until Edited)
   ========================================================================== */
function LiveResumeDocumentPreview({ data, templateId }) {
  const isJakesLatex = templateId === 'jakes_latex';
  const isHackerRank = templateId === 'hackerrank_classic';
  const isFaangNewGrad = templateId === 'faang_new_grad';
  const isModernSidebar = templateId === 'modern_sidebar';
  const isDataAi = templateId === 'data_ai_engineer';
  const isFresherNoExp = templateId === 'fresher_no_exp';
  const isExecutiveBanner = templateId === 'executive_pro';
  const isMinimalNordic = templateId === 'minimalist_nordic';

  const isCenteredHeader = isJakesLatex || isHackerRank || isFaangNewGrad;
  const isEduFirst = isFaangNewGrad || isFresherNoExp;
  const fontClass = isJakesLatex || isDataAi ? 'font-serif' : 'font-sans';

  if (!hasAnyResumeContent(data)) {
    return (
      <div className={`ats-paper-sheet rounded-2xl min-h-[540px] p-6 sm:p-8 ${fontClass}`} />
    );
  }

  const primaryContact = [data.email, data.phone, data.location].filter(Boolean);

  const socialLinks = [
    { label: 'LinkedIn', url: data.linkedin },
    { label: 'GitHub', url: data.github },
    { label: 'Portfolio', url: data.portfolio },
  ].filter((s) => Boolean(s.url && s.url.trim()));

  const renderCleanLinksBar = (darkBg = false) => {
    if (socialLinks.length === 0) return null;
    return (
      <div
        className={`flex flex-wrap items-center gap-2 text-[11px] font-bold ${
          isCenteredHeader && !darkBg ? 'justify-center' : ''
        }`}
      >
        {socialLinks.map((item, idx) => (
          <React.Fragment key={item.label}>
            {idx > 0 && <span className="text-slate-400">•</span>}
            <a
              href={normalizeHref(item.url)}
              target="_blank"
              rel="noopener noreferrer"
              className={
                darkBg
                  ? 'text-sky-300 underline hover:text-white'
                  : 'text-blue-700 underline hover:text-blue-900'
              }
            >
              {item.label} ↗
            </a>
          </React.Fragment>
        ))}
      </div>
    );
  };

  const SectionHeading = ({ title }) => {
    if (isJakesLatex || isDataAi) {
      return (
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-950 border-b border-slate-900 pb-0.5 mb-1.5">
          {title}
        </div>
      );
    }
    if (isHackerRank) {
      return (
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900 border-b-2 border-slate-800 pb-0.5 mb-1.5">
          {title}
        </div>
      );
    }
    if (isFaangNewGrad || isFresherNoExp) {
      return (
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700 border-b border-blue-200 pb-0.5 mb-1.5">
          {title}
        </div>
      );
    }
    if (isExecutiveBanner) {
      return (
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900 bg-slate-100 px-2 py-0.5 rounded mb-1.5">
          {title}
        </div>
      );
    }
    if (isMinimalNordic) {
      return (
        <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 mb-1.5">
          {title}
        </div>
      );
    }
    return (
      <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700 border-b border-blue-200 pb-0.5 mb-1.5">
        {title}
      </div>
    );
  };

  const renderSummaryBlock = () =>
    data.summary ? (
      <div>
        <SectionHeading title="Professional Summary" />
        <p className="text-[11.5px] text-slate-700 whitespace-pre-line">{data.summary}</p>
      </div>
    ) : null;

  const renderSkillsBlock = () => {
    const hasTech = (data.skills || []).length > 0;
    const hasSoft = (data.soft_skills || []).length > 0;
    if (!hasTech && !hasSoft) return null;

    return (
      <div className="space-y-1.5">
        <SectionHeading title="Skills & Competencies" />
        {isJakesLatex || isHackerRank || isDataAi || isMinimalNordic ? (
          <div className="space-y-1 text-[11.5px] text-slate-800 font-medium">
            {hasTech && (
              <p>
                <strong className="text-slate-950">Technical Skills: </strong>
                {data.skills.join(', ')}
              </p>
            )}
            {hasSoft && (
              <p>
                <strong className="text-slate-950">Soft Skills: </strong>
                {data.soft_skills.join(', ')}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            {hasTech && (
              <div className="flex flex-wrap gap-1.5">
                {data.skills.map((sk, idx) => (
                  <span
                    key={`${sk}-${idx}`}
                    className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[10.5px] font-semibold"
                  >
                    {sk}
                  </span>
                ))}
              </div>
            )}
            {hasSoft && (
              <div className="flex flex-wrap gap-1.5">
                {data.soft_skills.map((sk, idx) => (
                  <span
                    key={`${sk}-${idx}`}
                    className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[10.5px] font-semibold"
                  >
                    {sk}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderEducationBlock = () => {
    const validEdu = (data.education || []).filter(
      (edu) => edu.degree || edu.institution || edu.year || edu.score
    );
    if (validEdu.length === 0) return null;
    return (
      <div>
        <SectionHeading title="Education" />
        <div className="space-y-1.5">
          {validEdu.map((edu, idx) => (
            <div key={idx} className="flex items-start justify-between gap-2">
              <div>
                {edu.degree && (
                  <div className="font-bold text-slate-950 text-[11.5px]">{edu.degree}</div>
                )}
                {(edu.institution || edu.score) && (
                  <div className="text-[11px] text-slate-700">
                    {edu.institution}
                    {edu.institution && edu.score ? ` • ${edu.score}` : edu.score || ''}
                  </div>
                )}
              </div>
              {edu.year && (
                <span className="text-[11px] font-semibold text-slate-600 shrink-0">{edu.year}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderExperienceBlock = () => {
    const validExp = (data.experience || []).filter(
      (exp) =>
        exp.role ||
        exp.company ||
        exp.duration ||
        exp.description ||
        (Array.isArray(exp.highlights) && exp.highlights.length > 0)
    );
    if (validExp.length === 0) return null;
    return (
      <div>
        <SectionHeading title="Experience" />
        <div className="space-y-2">
          {validExp.map((exp, idx) => (
            <div key={idx} className="space-y-0.5">
              {(exp.role || exp.company || exp.duration) && (
                <div className="flex items-center justify-between gap-2 font-bold text-slate-950 text-[11.5px]">
                  <span>
                    {[exp.role, exp.company].filter(Boolean).join(' — ')}
                  </span>
                  {exp.duration && (
                    <span className="text-[11px] font-semibold text-slate-600">{exp.duration}</span>
                  )}
                </div>
              )}
              {exp.description && (
                <p className="text-[11px] text-slate-700 whitespace-pre-line">{exp.description}</p>
              )}
              {Array.isArray(exp.highlights) && exp.highlights.length > 0 && !exp.description && (
                <ul className="list-disc pl-4 text-[11px] text-slate-700 space-y-0.5">
                  {exp.highlights.map((h, hIdx) => (
                    <li key={hIdx}>{h}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderProjectsBlock = () => {
    const validProj = (data.projects || []).filter(
      (proj) =>
        proj.name ||
        proj.link ||
        proj.description ||
        (Array.isArray(proj.tech_stack) && proj.tech_stack.length > 0)
    );
    if (validProj.length === 0) return null;
    return (
      <div>
        <SectionHeading title="Projects" />
        <div className="space-y-2">
          {validProj.map((proj, idx) => (
            <div key={idx} className="space-y-0.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-950 text-[11.5px] inline-flex items-center gap-1.5">
                  {proj.name && <span>{proj.name}</span>}
                  {proj.link && (
                    <a
                      href={normalizeHref(proj.link)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-blue-700 underline text-[10.5px]"
                    >
                      Live Link ↗
                    </a>
                  )}
                </span>
                {Array.isArray(proj.tech_stack) && proj.tech_stack.length > 0 && (
                  <span className="text-[10.5px] font-semibold text-slate-600 italic">
                    {proj.tech_stack.join(', ')}
                  </span>
                )}
              </div>
              {proj.description && (
                <p className="text-[11px] text-slate-700 whitespace-pre-line">{proj.description}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderCertificationsBlock = () => {
    const validCerts = (data.certifications || []).filter(
      (cert) => cert.name || cert.issuer || cert.year || cert.link
    );
    if (validCerts.length === 0) return null;
    return (
      <div>
        <SectionHeading title="Certifications" />
        <div className="space-y-1">
          {validCerts.map((cert, idx) => (
            <div key={idx} className="text-[11px] text-slate-700">
              <span>{cert.name}</span>
              {cert.issuer ? ` — ${cert.issuer}` : ''}
              {cert.year ? ` (${cert.year})` : ''}
              {cert.link && (
                <a
                  href={normalizeHref(cert.link)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 underline font-bold ml-1.5"
                >
                  Credential ↗
                </a>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderCustomSectionsBlock = () =>
    (data.custom_sections || []).map((csec, sIdx) => {
      const validItems = (csec.items || []).filter((item) => {
        if (typeof item === 'string') return item.trim().length > 0;
        return (
          item?.title ||
          item?.name ||
          item?.subtitle ||
          item?.year ||
          item?.description ||
          item?.link
        );
      });
      if (!csec.title && validItems.length === 0) return null;
      return (
        <div key={sIdx}>
          {csec.title && <SectionHeading title={csec.title} />}
          <div className="space-y-1.5">
            {validItems.map((item, iIdx) => {
              if (typeof item === 'string') {
                return (
                  <div key={iIdx} className="text-[11px] text-slate-700">
                    - {item}
                  </div>
                );
              }
              const label = item.title || item.name || item.degree || item.role || '';
              const sub = item.subtitle || item.institution || item.company || item.issuer || '';
              const yr = item.year || item.duration || '';
              const desc = item.description || '';
              return (
                <div key={iIdx} className="space-y-0.5">
                  {(label || sub || yr || item.link) && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-950 text-[11.5px] inline-flex items-center gap-1.5">
                        <span>
                          {label}
                          {sub ? ` — ${sub}` : ''}
                        </span>
                        {item.link && (
                          <a
                            href={normalizeHref(item.link)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-700 underline font-bold text-[10.5px]"
                          >
                            Link ↗
                          </a>
                        )}
                      </span>
                      {yr && <span className="text-[11px] font-semibold text-slate-600">{yr}</span>}
                    </div>
                  )}
                  {desc && <p className="text-[11px] text-slate-700 whitespace-pre-line">{desc}</p>}
                </div>
              );
            })}
          </div>
        </div>
      );
    });

  const hasHeaderInfo =
    data.full_name || data.headline || primaryContact.length > 0 || socialLinks.length > 0;

  if (isModernSidebar) {
    return (
      <div className={`ats-paper-sheet rounded-2xl overflow-hidden text-slate-900 text-xs leading-relaxed ${fontClass}`}>
        <div className="grid grid-cols-12 min-h-[540px]">
          <div className="col-span-4 bg-slate-100/90 border-r border-slate-200 p-5 space-y-4">
            {(data.full_name || data.headline) && (
              <div className="space-y-1 border-b border-slate-300 pb-3">
                {data.full_name && (
                  <h3 className="text-base font-extrabold text-slate-950 leading-tight">
                    {data.full_name}
                  </h3>
                )}
                {data.headline && (
                  <div className="text-[11px] font-bold text-blue-700">{data.headline}</div>
                )}
              </div>
            )}

            {(data.email || data.phone || data.location || socialLinks.length > 0) && (
              <div className="space-y-1.5 text-[10.5px] text-slate-700">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                  Contact & Profiles
                </div>
                {data.email && <div className="break-all">✉ {data.email}</div>}
                {data.phone && <div>☎ {data.phone}</div>}
                {data.location && <div>📍 {data.location}</div>}
                {socialLinks.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {socialLinks.map((s) => (
                      <a
                        key={s.label}
                        href={normalizeHref(s.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 font-bold text-[10px] underline"
                      >
                        {s.label} ↗
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}

            {renderSkillsBlock()}
            {renderEducationBlock()}
            {renderCertificationsBlock()}
          </div>

          <div className="col-span-8 p-6 space-y-4">
            {renderSummaryBlock()}
            {renderExperienceBlock()}
            {renderProjectsBlock()}
            {renderCustomSectionsBlock()}
          </div>
        </div>
      </div>
    );
  }

  if (isExecutiveBanner) {
    return (
      <div className={`ats-paper-sheet rounded-2xl overflow-hidden text-slate-900 text-xs leading-relaxed ${fontClass}`}>
        {hasHeaderInfo && (
          <div className="bg-slate-900 text-white px-7 py-5 space-y-1.5">
            {data.full_name && (
              <h3 className="text-xl font-extrabold tracking-tight">
                {data.full_name}
              </h3>
            )}
            {data.headline && (
              <div className="text-xs font-semibold text-sky-300">{data.headline}</div>
            )}
            {primaryContact.length > 0 && (
              <div className="text-[11px] text-slate-300">
                {primaryContact.join('  •  ')}
              </div>
            )}
            {renderCleanLinksBar(true)}
          </div>
        )}

        <div className="p-6 sm:p-7 space-y-4">
          {renderSummaryBlock()}
          {renderSkillsBlock()}
          {renderExperienceBlock()}
          {renderProjectsBlock()}
          {renderEducationBlock()}
          {renderCertificationsBlock()}
          {renderCustomSectionsBlock()}
        </div>
      </div>
    );
  }

  return (
    <div className={`ats-paper-sheet rounded-2xl min-h-[540px] p-6 sm:p-8 text-slate-900 space-y-3.5 text-xs leading-relaxed ${fontClass}`}>
      {hasHeaderInfo && (
        <div
          className={`pb-3 ${
            isCenteredHeader ? 'text-center border-b-2 border-slate-900' : 'border-b border-slate-300'
          } space-y-1`}
        >
          {data.full_name && (
            <h3 className="text-xl font-extrabold tracking-tight text-slate-950">
              {data.full_name}
            </h3>
          )}
          {data.headline && (
            <div className={`text-xs font-bold ${isEduFirst ? 'text-blue-700' : 'text-slate-700'}`}>
              {data.headline}
            </div>
          )}
          {primaryContact.length > 0 && (
            <div className="text-[11px] text-slate-600 font-medium">
              {primaryContact.join('  |  ')}
            </div>
          )}
          {renderCleanLinksBar(false)}
        </div>
      )}

      {isEduFirst ? (
        <>
          {renderSummaryBlock()}
          {renderEducationBlock()}
          {renderSkillsBlock()}
          {renderProjectsBlock()}
          {renderExperienceBlock()}
          {renderCertificationsBlock()}
          {renderCustomSectionsBlock()}
        </>
      ) : (
        <>
          {renderSummaryBlock()}
          {renderSkillsBlock()}
          {renderExperienceBlock()}
          {renderProjectsBlock()}
          {renderEducationBlock()}
          {renderCertificationsBlock()}
          {renderCustomSectionsBlock()}
        </>
      )}
    </div>
  );
}

export default function AtsBuilderPage() {
  const navigate = useNavigate();
  const atsFileRef = useRef(null);

  const [activeTab, setActiveTab] = useState('builder');
  const [banner, setBanner] = useState({ type: '', text: '' });

  // ==================== TAB 1: ATS CHECKER STATE ====================
  const [atsSourceMode, setAtsSourceMode] = useState('upload');
  const [existingResumes, setExistingResumes] = useState([]);
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [atsUploadFile, setAtsUploadFile] = useState(null);
  const [atsTargetRole, setAtsTargetRole] = useState('');
  const [atsJobDesc, setAtsJobDesc] = useState('');
  const [analyzingAts, setAnalyzingAts] = useState(false);
  const [atsResult, setAtsResult] = useState(null);
  const [prefillingBuilder, setPrefillingBuilder] = useState(false);

  // ==================== TAB 2: RESUME BUILDER STATE ====================
  const [templates, setTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState('jakes_latex');
  const [versions, setVersions] = useState([]);
  const [activeVersionId, setActiveVersionId] = useState(null);
  const [draftName, setDraftName] = useState('My ATS Resume');
  const [builderData, setBuilderData] = useState(EMPTY_BUILDER_DATA);
  const [builderSourceMode, setBuilderSourceMode] = useState('scratch');
  const [atsGuidanceNotes, setAtsGuidanceNotes] = useState([]);
  const [newSkillInput, setNewSkillInput] = useState('');
  const [newSoftSkillInput, setNewSoftSkillInput] = useState('');

  const [loadingBuilder, setLoadingBuilder] = useState(false);
  const [savingVersion, setSavingVersion] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState('');
  const [pushingToResumes, setPushingToResumes] = useState(false);
  const [checkingBuiltAts, setCheckingBuiltAts] = useState(false);

  // Delete Draft Warning Modal State
  const [deleteTargetVersion, setDeleteTargetVersion] = useState(null);
  const [deletingVersion, setDeletingVersion] = useState(false);

  const [fullPreviewModalOpen, setFullPreviewModalOpen] = useState(false);
  const [pushedSuccessModal, setPushedSuccessModal] = useState(null);

  const loadInitialData = useCallback(async () => {
    try {
      const [resumesRes, tplRes, verRes] = await Promise.allSettled([
        api.get('/api/resumes'),
        api.get('/api/ats-builder/builder/templates'),
        api.get('/api/ats-builder/builder/versions'),
      ]);

      if (resumesRes.status === 'fulfilled') {
        const list = Array.isArray(resumesRes.value.data?.resumes)
          ? resumesRes.value.data.resumes
          : [];
        setExistingResumes(list);
        if (list.length > 0) {
          const activeOne = list.find((r) => r.is_active) || list[0];
          setSelectedResumeId(String(activeOne.id));
        }
      }

      if (tplRes.status === 'fulfilled') {
        const tpls = Array.isArray(tplRes.value.data?.templates)
          ? tplRes.value.data.templates
          : [];
        setTemplates(tpls);
        if (tpls.length > 0 && tpls[0].id) {
          setSelectedTemplate(tpls[0].id);
        }
      }

      if (verRes.status === 'fulfilled') {
        const vers = Array.isArray(verRes.value.data?.versions)
          ? verRes.value.data.versions
          : [];
        setVersions(vers);
      }
    } catch {}
  }, []);

  const handleInitFromProfile = useCallback(async (silent = false) => {
    setLoadingBuilder(true);
    setBuilderSourceMode('profile');
    try {
      const { data } = await api.get('/api/ats-builder/builder/init-from-profile');
      if (data?.builder_data) {
        setBuilderData({
          ...EMPTY_BUILDER_DATA,
          ...data.builder_data,
        });
        setActiveVersionId(null);
        if (!silent) {
          setBanner({
            type: 'success',
            text: 'Resume Builder synced with your Main Career Profile, links, technical & soft skills!',
          });
        }
      }
    } catch (err) {
      if (!silent) {
        setBanner({
          type: 'error',
          text: extractErrorMessage(err, 'Unable to load profile details into builder.'),
        });
      }
    } finally {
      setLoadingBuilder(false);
    }
  }, []);

  const handleStartFromScratch = () => {
    setBuilderSourceMode('scratch');
    setActiveVersionId(null);
    setDraftName('Custom Resume From Scratch');
    setAtsGuidanceNotes([]);
    setBuilderData(EMPTY_BUILDER_DATA);
    setBanner({
      type: 'success',
      text: 'Started a clean blank resume from scratch! Fill in any sections you want on the left.',
    });
  };

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const ensureSavedVersionId = async (forceNew = false) => {
    const payload = {
      version_name: draftName.trim() || 'My ATS Resume',
      template_id: selectedTemplate,
      resume_content: builderData,
    };
    if (activeVersionId && !forceNew) {
      await api.put(`/api/ats-builder/builder/versions/${activeVersionId}`, payload);
      return activeVersionId;
    }
    const { data } = await api.post('/api/ats-builder/builder/versions', payload);
    const createdId = data?.version?.id;
    if (createdId) setActiveVersionId(createdId);
    await loadInitialData();
    return createdId;
  };

  const handleDownloadBuiltResume = async (format) => {
    if (downloadingFormat) return;
    setDownloadingFormat(format);
    setBanner({ type: '', text: '' });
    try {
      const verId = await ensureSavedVersionId(false);
      const response = await api.get(
        `/api/ats-builder/builder/versions/${verId}/download`,
        {
          params: { format },
          responseType: 'blob',
        }
      );
      const blob = new Blob([response.data]);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeFile = (draftName.trim() || 'ATS_Resume').replace(/[^a-z0-9_-]/gi, '_');
      a.href = url;
      a.download = `${safeFile}_${selectedTemplate}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setBanner({
        type: 'success',
        text: `Downloaded ${safeFile}_${selectedTemplate}.${format}!`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, `Failed to export ${format.toUpperCase()} resume.`),
      });
    } finally {
      setDownloadingFormat('');
    }
  };

  const handleRunAtsCheck = async (e) => {
    e.preventDefault();
    setBanner({ type: '', text: '' });

    if (atsSourceMode === 'upload' && !atsUploadFile) {
      setBanner({ type: 'error', text: 'Please select a PDF, DOCX, or TXT resume file to audit.' });
      return;
    }
    if (atsSourceMode === 'existing' && !selectedResumeId) {
      setBanner({ type: 'error', text: 'Please select one of your uploaded resumes.' });
      return;
    }

    setAnalyzingAts(true);
    try {
      let responseData = null;
      if (atsSourceMode === 'upload') {
        const fd = new FormData();
        fd.append('file', atsUploadFile);
        if (atsTargetRole.trim()) fd.append('target_role', atsTargetRole.trim());
        if (atsJobDesc.trim()) fd.append('job_description', atsJobDesc.trim());

        const { data } = await api.post('/api/ats-builder/ats/analyze-upload', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        responseData = data;
      } else {
        const { data } = await api.post('/api/ats-builder/ats/analyze-existing', {
          resume_id: Number(selectedResumeId),
          target_role: atsTargetRole.trim() || null,
          job_description: atsJobDesc.trim() || null,
        });
        responseData = data;
      }

      setAtsResult(responseData);
      setBanner({
        type: 'success',
        text: `ATS Evaluation complete! Your resume scored ${Math.round(responseData?.score || 0)}%.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'ATS evaluation failed. Please try again.'),
      });
    } finally {
      setAnalyzingAts(false);
    }
  };

  const handleApplyImprovementsInBuilder = async () => {
    if (!atsResult?.id) return;
    setPrefillingBuilder(true);
    try {
      const { data } = await api.get(`/api/ats-builder/ats/${atsResult.id}/prefill-builder`);
      if (data?.builder_data) {
        setBuilderData({
          ...EMPTY_BUILDER_DATA,
          ...data.builder_data,
        });
      }
      setAtsGuidanceNotes(Array.isArray(data?.improvements) ? data.improvements : []);
      setActiveVersionId(null);
      setDraftName(
        atsTargetRole.trim() ? `${atsTargetRole.trim()} Resume` : 'ATS Improved Resume'
      );
      setActiveTab('builder');
      setBanner({
        type: 'success',
        text: 'Loaded your Main Career Profile & ATS improvement checklist into the Resume Builder!',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Could not prefill Resume Builder.'),
      });
    } finally {
      setPrefillingBuilder(false);
    }
  };

  const handleAddSkillTag = (e) => {
    e?.preventDefault();
    const clean = newSkillInput.trim();
    if (!clean) return;
    if (!(builderData.skills || []).some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setBuilderData((prev) => ({ ...prev, skills: [...(prev.skills || []), clean] }));
    }
    setNewSkillInput('');
  };

  const handleAddSoftSkillTag = (e) => {
    e?.preventDefault();
    const clean = newSoftSkillInput.trim();
    if (!clean) return;
    if (!(builderData.soft_skills || []).some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setBuilderData((prev) => ({ ...prev, soft_skills: [...(prev.soft_skills || []), clean] }));
    }
    setNewSoftSkillInput('');
  };

  const handleQuickInjectKeyword = (kw) => {
    const clean = String(kw || '').trim();
    if (!clean) return;
    if (!(builderData.skills || []).some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setBuilderData((prev) => ({ ...prev, skills: [...(prev.skills || []), clean] }));
      setBanner({
        type: 'success',
        text: `Added '${clean}' to your Resume Builder skills!`,
      });
    }
  };

  const handleRemoveSkillTag = (idx) => {
    setBuilderData((prev) => ({
      ...prev,
      skills: (prev.skills || []).filter((_, i) => i !== idx),
    }));
  };

  const handleRemoveSoftSkillTag = (idx) => {
    setBuilderData((prev) => ({
      ...prev,
      soft_skills: (prev.soft_skills || []).filter((_, i) => i !== idx),
    }));
  };

  const updateListItem = (sectionKey, idx, field, val) => {
    setBuilderData((prev) => ({
      ...prev,
      [sectionKey]: (prev[sectionKey] || []).map((row, i) =>
        i === idx ? { ...row, [field]: val } : row
      ),
    }));
  };

  const addListItem = (sectionKey, templateObj) => {
    setBuilderData((prev) => ({
      ...prev,
      [sectionKey]: [...(prev[sectionKey] || []), templateObj],
    }));
  };

  const removeListItem = (sectionKey, idx) => {
    setBuilderData((prev) => ({
      ...prev,
      [sectionKey]: (prev[sectionKey] || []).filter((_, i) => i !== idx),
    }));
  };

  const handleAddCustomSection = () => {
    setBuilderData((prev) => ({
      ...prev,
      custom_sections: [
        ...(prev.custom_sections || []),
        {
          title: 'Achievements & Leadership',
          items: [{ title: '', subtitle: '', year: '', link: '', description: '' }],
        },
      ],
    }));
  };

  const handleRemoveCustomSection = (secIdx) => {
    setBuilderData((prev) => ({
      ...prev,
      custom_sections: (prev.custom_sections || []).filter((_, i) => i !== secIdx),
    }));
  };

  const handleUpdateCustomSectionTitle = (secIdx, newTitle) => {
    setBuilderData((prev) => ({
      ...prev,
      custom_sections: (prev.custom_sections || []).map((sec, i) =>
        i === secIdx ? { ...sec, title: newTitle } : sec
      ),
    }));
  };

  const handleAddCustomSectionEntry = (secIdx) => {
    setBuilderData((prev) => ({
      ...prev,
      custom_sections: (prev.custom_sections || []).map((sec, i) =>
        i === secIdx
          ? {
              ...sec,
              items: [
                ...(sec.items || []),
                { title: '', subtitle: '', year: '', link: '', description: '' },
              ],
            }
          : sec
      ),
    }));
  };

  const handleUpdateCustomSectionEntry = (secIdx, itemIdx, field, val) => {
    setBuilderData((prev) => ({
      ...prev,
      custom_sections: (prev.custom_sections || []).map((sec, i) => {
        if (i !== secIdx) return sec;
        const updatedItems = (sec.items || []).map((item, j) => {
          if (j !== itemIdx) return item;
          const baseObj =
            typeof item === 'object' && item !== null
              ? item
              : { title: String(item), subtitle: '', year: '', link: '', description: '' };
          return { ...baseObj, [field]: val };
        });
        return { ...sec, items: updatedItems };
      }),
    }));
  };

  const handleRemoveCustomSectionEntry = (secIdx, itemIdx) => {
    setBuilderData((prev) => ({
      ...prev,
      custom_sections: (prev.custom_sections || []).map((sec, i) =>
        i === secIdx
          ? { ...sec, items: (sec.items || []).filter((_, j) => j !== itemIdx) }
          : sec
      ),
    }));
  };

  const handleSaveBuilderVersion = async (asNew = false) => {
    setSavingVersion(true);
    setBanner({ type: '', text: '' });
    try {
      const payload = {
        version_name: draftName.trim() || 'My ATS Resume',
        template_id: selectedTemplate,
        resume_content: builderData,
      };

      if (activeVersionId && !asNew) {
        const { data } = await api.put(
          `/api/ats-builder/builder/versions/${activeVersionId}`,
          payload
        );
        setBanner({ type: 'success', text: data?.message || 'Updated saved draft!' });
      } else {
        const { data } = await api.post('/api/ats-builder/builder/versions', payload);
        if (data?.version?.id) {
          setActiveVersionId(data.version.id);
        }
        setBanner({ type: 'success', text: data?.message || 'Saved new resume version!' });
      }
      await loadInitialData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to save resume version.'),
      });
    } finally {
      setSavingVersion(false);
    }
  };

  const handleSelectSavedVersion = (ver) => {
    if (!ver) return;
    setActiveVersionId(ver.id);
    setSelectedTemplate(ver.template_id || 'jakes_latex');
    setDraftName(ver.version_name.replace(/\s*\(v\d+\)$/, ''));
    setBuilderData({
      ...EMPTY_BUILDER_DATA,
      ...(ver.resume_content || {}),
    });
    setBanner({ type: 'success', text: `Loaded '${ver.version_name}' into editor.` });
  };

  const handleConfirmDeleteVersion = async () => {
    if (!deleteTargetVersion?.id || deletingVersion) return;
    const targetId = deleteTargetVersion.id;
    const targetName = deleteTargetVersion.version_name;

    setDeletingVersion(true);
    try {
      const { data } = await api.delete(`/api/ats-builder/builder/versions/${targetId}`);
      setVersions((prev) => prev.filter((v) => v.id !== targetId));
      if (activeVersionId === targetId) {
        setActiveVersionId(null);
      }
      setDeleteTargetVersion(null);
      setBanner({
        type: 'success',
        text: data?.message || `Deleted saved draft '${targetName}'.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to delete saved resume draft.'),
      });
    } finally {
      setDeletingVersion(false);
    }
  };

  const handleCheckAtsOnBuiltDraft = async () => {
    setCheckingBuiltAts(true);
    try {
      const verId = await ensureSavedVersionId(false);
      const { data } = await api.post(
        `/api/ats-builder/builder/versions/${verId}/check-ats`,
        {
          target_role: atsTargetRole.trim() || builderData.headline || null,
          job_description: atsJobDesc.trim() || null,
        }
      );
      setAtsResult(data);
      setActiveTab('ats');
      setBanner({
        type: 'success',
        text: `Built resume scored ${Math.round(data?.score || 0)}% on ATS Audit!`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to evaluate built resume.'),
      });
    } finally {
      setCheckingBuiltAts(false);
    }
  };

  const handleSendBuiltToResumesPage = async () => {
    setPushingToResumes(true);
    try {
      const verId = await ensureSavedVersionId(false);
      const { data } = await api.post(
        `/api/ats-builder/builder/versions/${verId}/use`
      );
      setPushedSuccessModal(data?.resume || { resume_name: `${draftName}.pdf` });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to add built resume to Resumes page.'),
      });
    } finally {
      setPushingToResumes(false);
    }
  };

  const scoreMeta = atsResult ? getScoreBadge(atsResult.score) : null;

  const templateDropdownOptions = templates.map((tpl) => ({
    value: tpl.id,
    label: tpl.name,
    sub: `${tpl.audience} — Free ATS`,
  }));

  const existingResumeOptions = existingResumes.map((r) => ({
    value: String(r.id),
    label: `${r.resume_name} (v${r.version_number} • ${r.analysis_status})`,
  }));

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6 pb-12"
    >
      {/* FEEDBACK BANNER */}
      <AnimatePresence>
        {banner.text && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`px-4 py-3 rounded-2xl border text-xs font-extrabold flex items-center justify-between gap-3 backdrop-blur-2xl ${
              banner.type === 'success'
                ? 'bg-emerald-50/85 border-emerald-200 text-emerald-800'
                : 'bg-rose-50/85 border-rose-200 text-rose-800'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner({ type: '', text: '' })}
              className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================
          PURE LIQUID GLASS HERO + ANIMATED MODE SWITCHER
          ================================================================ */}
      <motion.section
        variants={cardVariants}
        initial="hidden"
        animate="visible"
        className="ats-glass-hero rounded-[2.2rem] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
      >
        <div className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full bg-gradient-to-br from-emerald-400/25 via-sky-400/15 to-blue-500/25 blur-3xl" />

        <div className="relative z-10 space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 backdrop-blur-xl border border-white text-xs font-extrabold text-slate-900 shadow-2xs">
            <AtsBuilderColorIcon className="w-4 h-4" />
            <span>ATS Compatibility Engine & Resume Studio</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            ATS Audit &{' '}
            <span className="bg-gradient-to-r from-blue-700 via-sky-600 to-emerald-600 bg-clip-text text-transparent">
              Resume Builder
            </span>
          </h1>

          <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
            Build a resume from scratch or sync from your profile using 8 free ATS-friendly templates (Jake’s LaTeX SWE, HackerRank Classic, FAANG New-Grad & more), export PDF/DOCX, or send straight to the Resumes page.
          </p>
        </div>

        {/* Sliding Liquid Bubble Mode Switcher */}
        <div className="relative z-10 flex items-center gap-1.5 p-1.5 rounded-full bg-white/55 backdrop-blur-2xl border border-white shadow-sm shrink-0">
          {[
            { key: 'builder', label: '1. Resume Builder Studio' },
            { key: 'ats', label: '2. ATS Score Checker' },
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`relative px-4 py-2.5 rounded-full text-xs font-extrabold transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-800 hover:text-blue-800'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="ats-mode-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                    className="absolute inset-0 rounded-full ws-btn-primary -z-10"
                  />
                )}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </motion.section>

      <AnimatePresence mode="wait">
        {activeTab === 'ats' ? (
          /* ================================================================
             TAB 2: ATS SCORE CHECKER & IMPROVEMENT AUDIT
             ================================================================ */
          <motion.div
            key="tab-ats"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.24 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6"
          >
            <section className="lg:col-span-5 ats-glass-card rounded-[2rem] p-6 space-y-4 h-fit">
              <div className="flex items-center gap-2 pb-2.5 border-b border-white/80">
                <SparklesColorIcon className="w-5 h-5" />
                <h2 className="text-base font-extrabold text-slate-950">Run ATS Resume Audit</h2>
              </div>

              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-white/60 border border-white">
                <button
                  type="button"
                  onClick={() => setAtsSourceMode('upload')}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    atsSourceMode === 'upload'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-800 hover:bg-white/80'
                  }`}
                >
                  Upload New File
                </button>
                <button
                  type="button"
                  onClick={() => setAtsSourceMode('existing')}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    atsSourceMode === 'existing'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-800 hover:bg-white/80'
                  }`}
                >
                  Workspace Resume ({existingResumes.length})
                </button>
              </div>

              <form onSubmit={handleRunAtsCheck} className="space-y-3.5">
                {atsSourceMode === 'upload' ? (
                  <div>
                    <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                      Resume File (PDF, DOCX, or TXT) *
                    </label>
                    <input
                      ref={atsFileRef}
                      type="file"
                      accept=".pdf,.docx,.txt"
                      onChange={(e) => setAtsUploadFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                    <motion.button
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.99 }}
                      type="button"
                      onClick={() => atsFileRef.current?.click()}
                      className="w-full p-4 rounded-2xl border-2 border-dashed border-blue-300 bg-white/75 hover:bg-white text-center space-y-1 transition cursor-pointer"
                    >
                      <div className="text-xs font-extrabold text-blue-800">
                        {atsUploadFile ? `📄 ${atsUploadFile.name}` : '+ Choose PDF, DOCX, or TXT'}
                      </div>
                      <div className="text-[11px] font-medium text-slate-600">
                        Evaluated ephemerally without overwriting your active resume
                      </div>
                    </motion.button>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                      Select Saved Resume *
                    </label>
                    {existingResumes.length === 0 ? (
                      <div className="ats-inner-tile rounded-2xl p-3.5 text-xs font-semibold text-slate-700">
                        No resumes uploaded yet. Switch to <strong>Upload New File</strong> above.
                      </div>
                    ) : (
                      <LiquidGlassSelect
                        value={selectedResumeId}
                        onChange={(val) => setSelectedResumeId(String(val))}
                        placeholder="Select Workspace Resume"
                        options={existingResumeOptions}
                      />
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                    Target Role <span className="text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={atsTargetRole}
                    onChange={(e) => setAtsTargetRole(e.target.value)}
                    placeholder="e.g., Frontend Developer Intern / Full-Stack Engineer"
                    className="ats-input"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                    Job Description <span className="text-slate-400">(Optional — boosts keyword accuracy)</span>
                  </label>
                  <textarea
                    rows={5}
                    value={atsJobDesc}
                    onChange={(e) => setAtsJobDesc(e.target.value)}
                    placeholder="Paste the job description here to compare required keywords against your resume..."
                    className="ats-input resize-none"
                  />
                </div>

                <motion.button
                  whileTap={{ scale: 0.985 }}
                  type="submit"
                  disabled={analyzingAts}
                  className="ws-btn-primary w-full py-3 rounded-2xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {analyzingAts ? 'Running Deep ATS Audit...' : '✨ Calculate ATS Score →'}
                </motion.button>
              </form>
            </section>

            <section className="lg:col-span-7 space-y-5">
              {!atsResult ? (
                <div className="ats-glass-card rounded-[2rem] p-10 text-center space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-white/85 border border-white shadow-sm mx-auto flex items-center justify-center">
                    <AtsBuilderColorIcon className="w-7 h-7" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-950">
                    Ready for ATS Resume Evaluation
                  </h3>
                  <p className="text-xs text-slate-700 font-medium max-w-md mx-auto leading-relaxed">
                    Upload any resume or pick one from your workspace on the left to inspect your
                    ATS score, missing job keywords, section strengths, and actionable fixes.
                  </p>
                </div>
              ) : (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="ats-glass-card rounded-[2rem] p-6 sm:p-7 space-y-5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/80">
                    <div className="flex items-center gap-4 min-w-0">
                      <AtsScoreRing score={atsResult.score} />
                      <div className="space-y-1.5 min-w-0">
                        <span
                          className={`inline-block px-3 py-1 rounded-full border text-[11px] font-extrabold ${scoreMeta?.badge}`}
                        >
                          {scoreMeta?.label}
                        </span>
                        <h3 className="text-base sm:text-lg font-extrabold text-slate-950 truncate">
                          {atsResult.uploaded_file_name || 'Evaluated Resume'}
                        </h3>
                        {atsResult.target_role && (
                          <div className="text-xs font-bold text-blue-800 truncate">
                            Target: {atsResult.target_role}
                          </div>
                        )}
                      </div>
                    </div>

                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      disabled={prefillingBuilder}
                      onClick={handleApplyImprovementsInBuilder}
                      className="ws-btn-primary px-4 py-3 rounded-2xl text-xs font-extrabold shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {prefillingBuilder
                        ? 'Loading Builder...'
                        : 'Fix & Build Improved Resume →'}
                    </motion.button>
                  </div>

                  {(atsResult.missing_keywords || []).length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-slate-950">
                          Missing ATS Keywords ({atsResult.missing_keywords.length})
                        </span>
                        <span className="text-[10px] font-bold text-slate-600">
                          Click any keyword to add to Builder
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {atsResult.missing_keywords.map((kw, idx) => (
                          <motion.button
                            whileHover={{ scale: 1.04 }}
                            whileTap={{ scale: 0.96 }}
                            type="button"
                            key={`${kw}-${idx}`}
                            onClick={() => handleQuickInjectKeyword(kw)}
                            className="px-3 py-1 rounded-full bg-rose-50/90 hover:bg-blue-50 border border-rose-200 hover:border-blue-300 text-[11px] font-extrabold text-rose-700 hover:text-blue-800 transition cursor-pointer"
                          >
                            + {kw}
                          </motion.button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="ats-inner-tile rounded-2xl p-4 space-y-2">
                      <div className="text-xs font-extrabold text-emerald-800">✓ Key Strengths</div>
                      {(atsResult.strengths || []).length === 0 ? (
                        <div className="text-xs text-slate-600">No strengths recorded.</div>
                      ) : (
                        <ul className="space-y-1.5 text-xs text-slate-700 font-medium">
                          {atsResult.strengths.map((st, idx) => (
                            <li key={idx}>• {st}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="ats-inner-tile rounded-2xl p-4 space-y-2">
                      <div className="text-xs font-extrabold text-amber-800">! Areas to Improve</div>
                      {(atsResult.weaknesses || []).length === 0 ? (
                        <div className="text-xs text-slate-600">No major weaknesses found.</div>
                      ) : (
                        <ul className="space-y-1.5 text-xs text-slate-700 font-medium">
                          {atsResult.weaknesses.map((wk, idx) => (
                            <li key={idx}>• {wk}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {(atsResult.suggestions || []).length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-extrabold text-slate-950">
                        Actionable ATS Optimization Checklist
                      </div>
                      <div className="space-y-2">
                        {atsResult.suggestions.map((sg, idx) => (
                          <div
                            key={sg.id || idx}
                            className="ats-inner-tile rounded-2xl p-3.5 flex items-start gap-2.5 text-xs"
                          >
                            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-extrabold text-blue-800 shrink-0">
                              {sg.category}
                            </span>
                            <span className="text-slate-800 font-medium leading-relaxed">
                              {sg.suggestion}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </section>
          </motion.div>
        ) : (
          /* ================================================================
             TAB 1: EXECUTIVE RESUME BUILDER STUDIO
             ================================================================ */
          <motion.div
            key="tab-builder"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.24 }}
            className="space-y-5"
          >
            {/* Clean Liquid Glass Toolbar */}
            <section className="ats-toolbar-card rounded-[2rem] p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center p-1 rounded-2xl bg-white/65 border border-white shadow-2xs">
                    <button
                      type="button"
                      disabled={loadingBuilder}
                      onClick={() => handleInitFromProfile(false)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        builderSourceMode === 'profile'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-800 hover:bg-white/80'
                      }`}
                    >
                      {loadingBuilder ? 'Syncing...' : '↻ Sync Profile'}
                    </button>
                    <button
                      type="button"
                      onClick={handleStartFromScratch}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        builderSourceMode === 'scratch'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-800 hover:bg-white/80'
                      }`}
                    >
                      + Build From Scratch
                    </button>
                  </div>

                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="Draft title..."
                    className="ats-input !w-44"
                  />

                  <div className="w-64">
                    <LiquidGlassSelect
                      value={selectedTemplate}
                      onChange={(val) => setSelectedTemplate(val)}
                      placeholder="Select ATS Template"
                      options={templateDropdownOptions}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={savingVersion}
                    onClick={() => handleSaveBuilderVersion(false)}
                    className="ws-pill-btn px-3.5 py-2 rounded-2xl text-xs font-extrabold text-slate-900 cursor-pointer disabled:opacity-50"
                  >
                    {savingVersion ? 'Saving...' : activeVersionId ? 'Update Draft' : 'Save Draft'}
                  </button>

                  {activeVersionId && (
                    <button
                      type="button"
                      disabled={savingVersion}
                      onClick={() => handleSaveBuilderVersion(true)}
                      className="ws-pill-btn px-3 py-2 rounded-2xl text-xs font-extrabold text-blue-800 cursor-pointer disabled:opacity-50"
                    >
                      + Save as New Copy
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={Boolean(downloadingFormat)}
                    onClick={() => handleDownloadBuiltResume('pdf')}
                    className="ws-btn-primary px-4 py-2 rounded-2xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {downloadingFormat === 'pdf' ? 'Exporting...' : '⬇ Download PDF'}
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(downloadingFormat)}
                    onClick={() => handleDownloadBuiltResume('docx')}
                    className="ws-pill-btn px-3.5 py-2 rounded-2xl text-xs font-extrabold text-slate-900 cursor-pointer disabled:opacity-50"
                  >
                    {downloadingFormat === 'docx' ? 'Exporting...' : '⬇ DOCX'}
                  </button>

                  <button
                    type="button"
                    disabled={checkingBuiltAts}
                    onClick={handleCheckAtsOnBuiltDraft}
                    className="ws-pill-btn px-3.5 py-2 rounded-2xl text-xs font-extrabold text-blue-800 cursor-pointer disabled:opacity-50"
                  >
                    {checkingBuiltAts ? 'Scoring...' : 'Check ATS'}
                  </button>

                  <button
                    type="button"
                    disabled={pushingToResumes}
                    onClick={handleSendBuiltToResumesPage}
                    className="px-4 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {pushingToResumes ? 'Adding...' : 'Use in Resumes Page →'}
                  </button>
                </div>
              </div>
            </section>

            {/* Dedicated Visible Saved Resume Drafts Strip (With Load & Delete Warning Trigger) */}
            <section className="ats-glass-card rounded-[1.8rem] p-4 sm:p-5 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div className="flex items-center gap-2">
                  <ResumeColorIcon className="w-4 h-4" />
                  <span className="text-xs font-extrabold text-slate-950">
                    Your Saved Resume Drafts ({versions.length})
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-slate-600">
                  Load any saved draft to edit/export, or delete unneeded drafts
                </span>
              </div>

              {versions.length === 0 ? (
                <div className="ats-inner-tile rounded-2xl p-3.5 text-xs font-semibold text-slate-600">
                  No saved drafts yet. Edit your resume below and click <strong>Save Draft</strong> or <strong>⬇ Download PDF</strong> to save your first version here.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {versions.map((ver) => {
                    const isCurrent = activeVersionId === ver.id;
                    const tplObj = templates.find((t) => t.id === ver.template_id);
                    return (
                      <div
                        key={ver.id}
                        className={`p-3.5 rounded-2xl border flex items-center justify-between gap-2.5 transition ${
                          isCurrent
                            ? 'bg-white/95 border-blue-500 ring-2 ring-blue-500/20 shadow-xs'
                            : 'ats-inner-tile'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-slate-950 truncate">
                            {ver.version_name}
                          </div>
                          <div className="text-[10.5px] font-bold text-blue-700 truncate">
                            {tplObj?.name || ver.template_id}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSelectSavedVersion(ver)}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold cursor-pointer ${
                              isCurrent
                                ? 'bg-blue-600 text-white'
                                : 'ws-pill-btn text-slate-900 hover:text-blue-800'
                            }`}
                          >
                            {isCurrent ? 'Editing ✓' : 'Load'}
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteTargetVersion(ver)}
                            title={`Delete ${ver.version_name}`}
                            aria-label={`Delete ${ver.version_name}`}
                            className="w-8 h-8 rounded-xl bg-rose-50/90 hover:bg-rose-100 border border-rose-200/80 text-rose-700 flex items-center justify-center transition cursor-pointer"
                          >
                            <svg
                              viewBox="0 0 20 20"
                              fill="currentColor"
                              className="w-4 h-4"
                            >
                              <path
                                fillRule="evenodd"
                                d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.58 7.72a.75.75 0 00-1.5.06l.3 7.5a.75.75 0 101.5-.06l-.3-7.5zm4.34.06a.75.75 0 10-1.5-.06l-.3 7.5a.75.75 0 101.5.06l.3-7.5z"
                                clipRule="evenodd"
                              />
                            </svg>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {atsGuidanceNotes.length > 0 && (
              <div className="ats-glass-card rounded-3xl p-4 space-y-2 border-blue-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-blue-900">
                    ATS Improvement Checklist to Apply Below:
                  </span>
                  <button
                    type="button"
                    onClick={() => setAtsGuidanceNotes([])}
                    className="text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Dismiss ✕
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {atsGuidanceNotes.map((g, idx) => (
                    <div key={idx} className="text-[11px] font-semibold text-slate-800 bg-white/80 rounded-xl p-2.5">
                      <strong className="text-blue-800">{g.category}:</strong> {g.suggestion}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Split Editor (Left 6 cols) + Live Paper Preview (Right 6 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* LEFT: Complete Structured Form Editor */}
              <div className="lg:col-span-6 ats-glass-card rounded-[2rem] p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-white/80 pb-2.5">
                  <h2 className="text-base font-extrabold text-slate-950">
                    Resume Content Editor
                  </h2>
                  <span className="text-[11px] font-bold text-blue-800">
                    {builderSourceMode === 'scratch' ? 'Building From Scratch' : 'Profile-Synced Mode'}
                  </span>
                </div>

                {/* Contact & Profile Links */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={builderData.full_name}
                      onChange={(e) =>
                        setBuilderData((p) => ({ ...p, full_name: e.target.value }))
                      }
                      className="ats-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      value={builderData.email}
                      onChange={(e) =>
                        setBuilderData((p) => ({ ...p, email: e.target.value }))
                      }
                      className="ats-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                      Phone
                    </label>
                    <input
                      type="text"
                      value={builderData.phone}
                      onChange={(e) =>
                        setBuilderData((p) => ({ ...p, phone: e.target.value }))
                      }
                      className="ats-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                      Location
                    </label>
                    <input
                      type="text"
                      value={builderData.location}
                      onChange={(e) =>
                        setBuilderData((p) => ({ ...p, location: e.target.value }))
                      }
                      className="ats-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                      LinkedIn URL (Renders as “LinkedIn ↗”)
                    </label>
                    <input
                      type="text"
                      value={builderData.linkedin}
                      onChange={(e) =>
                        setBuilderData((p) => ({ ...p, linkedin: e.target.value }))
                      }
                      placeholder="https://linkedin.com/in/username"
                      className="ats-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                      GitHub URL (Renders as “GitHub ↗”)
                    </label>
                    <input
                      type="text"
                      value={builderData.github}
                      onChange={(e) =>
                        setBuilderData((p) => ({ ...p, github: e.target.value }))
                      }
                      placeholder="https://github.com/username"
                      className="ats-input"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                      Portfolio URL (Renders as “Portfolio ↗”)
                    </label>
                    <input
                      type="text"
                      value={builderData.portfolio || ''}
                      onChange={(e) =>
                        setBuilderData((p) => ({ ...p, portfolio: e.target.value }))
                      }
                      placeholder="https://yourportfolio.com"
                      className="ats-input"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    Professional Headline
                  </label>
                  <input
                    type="text"
                    value={builderData.headline}
                    onChange={(e) =>
                      setBuilderData((p) => ({ ...p, headline: e.target.value }))
                    }
                    placeholder="e.g., Full-Stack Developer | React, FastAPI & PostgreSQL"
                    className="ats-input"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    Career Summary
                  </label>
                  <textarea
                    rows={3}
                    value={builderData.summary}
                    onChange={(e) =>
                      setBuilderData((p) => ({ ...p, summary: e.target.value }))
                    }
                    className="ats-input resize-none"
                  />
                </div>

                {/* Technical Skills Manager */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-extrabold text-slate-800">
                    Technical & Core Skills ({(builderData.skills || []).length})
                  </label>
                  <form onSubmit={handleAddSkillTag} className="flex gap-2">
                    <input
                      type="text"
                      value={newSkillInput}
                      onChange={(e) => setNewSkillInput(e.target.value)}
                      placeholder="Add technical skill (e.g., React, Python, SQL)..."
                      className="ats-input flex-1"
                    />
                    <button
                      type="submit"
                      className="ws-btn-primary px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
                    >
                      + Add
                    </button>
                  </form>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(builderData.skills || []).map((sk, idx) => (
                      <span
                        key={`${sk}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 border border-white text-xs font-bold text-slate-900"
                      >
                        <span>{sk}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSkillTag(idx)}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Soft Skills Manager */}
                <div className="space-y-2 pt-1">
                  <label className="block text-[11px] font-extrabold text-violet-900">
                    Soft Skills & Interpersonal Strengths ({(builderData.soft_skills || []).length})
                  </label>
                  <form onSubmit={handleAddSoftSkillTag} className="flex gap-2">
                    <input
                      type="text"
                      value={newSoftSkillInput}
                      onChange={(e) => setNewSoftSkillInput(e.target.value)}
                      placeholder="Add soft skill (e.g., Leadership, Communication, Problem Solving)..."
                      className="ats-input flex-1"
                    />
                    <button
                      type="submit"
                      className="ws-pill-btn px-4 py-2 rounded-xl text-xs font-extrabold text-violet-900 cursor-pointer"
                    >
                      + Add Soft
                    </button>
                  </form>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(builderData.soft_skills || []).map((sk, idx) => (
                      <span
                        key={`${sk}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-50/90 border border-violet-200 text-xs font-bold text-violet-950"
                      >
                        <span>{sk}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSoftSkillTag(idx)}
                          className="text-violet-400 hover:text-rose-600 cursor-pointer"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Experience Editor */}
                <div className="space-y-2.5 pt-2 border-t border-white/80">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-950">Experience</span>
                    <button
                      type="button"
                      onClick={() =>
                        addListItem('experience', {
                          role: '',
                          company: '',
                          duration: '',
                          description: '',
                        })
                      }
                      className="ws-pill-btn px-3 py-1 rounded-full text-[11px] font-extrabold text-blue-800 cursor-pointer"
                    >
                      + Add Experience
                    </button>
                  </div>
                  {(builderData.experience || []).map((exp, idx) => (
                    <div key={idx} className="ats-inner-tile rounded-2xl p-3.5 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-extrabold uppercase text-blue-800">
                          Experience #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeListItem('experience', idx)}
                          className="text-[11px] font-bold text-rose-600 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={exp.role || ''}
                          onChange={(e) => updateListItem('experience', idx, 'role', e.target.value)}
                          placeholder="Role / Title"
                          className="ats-input"
                        />
                        <input
                          type="text"
                          value={exp.company || ''}
                          onChange={(e) =>
                            updateListItem('experience', idx, 'company', e.target.value)
                          }
                          placeholder="Company"
                          className="ats-input"
                        />
                        <input
                          type="text"
                          value={exp.duration || ''}
                          onChange={(e) =>
                            updateListItem('experience', idx, 'duration', e.target.value)
                          }
                          placeholder="Duration"
                          className="ats-input"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={
                          exp.description ||
                          (Array.isArray(exp.highlights) ? exp.highlights.join('\n') : '')
                        }
                        onChange={(e) =>
                          updateListItem('experience', idx, 'description', e.target.value)
                        }
                        placeholder="Achievements & responsibilities..."
                        className="ats-input resize-none"
                      />
                    </div>
                  ))}
                </div>

                {/* Projects Editor */}
                <div className="space-y-2.5 pt-2 border-t border-white/80">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-950">Projects</span>
                    <button
                      type="button"
                      onClick={() =>
                        addListItem('projects', {
                          name: '',
                          link: '',
                          tech_stack: [],
                          description: '',
                        })
                      }
                      className="ws-pill-btn px-3 py-1 rounded-full text-[11px] font-extrabold text-blue-800 cursor-pointer"
                    >
                      + Add Project
                    </button>
                  </div>
                  {(builderData.projects || []).map((proj, idx) => (
                    <div key={idx} className="ats-inner-tile rounded-2xl p-3.5 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-extrabold uppercase text-blue-800">
                          Project #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeListItem('projects', idx)}
                          className="text-[11px] font-bold text-rose-600 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={proj.name || ''}
                          onChange={(e) => updateListItem('projects', idx, 'name', e.target.value)}
                          placeholder="Project Name"
                          className="ats-input"
                        />
                        <input
                          type="text"
                          value={proj.link || ''}
                          onChange={(e) => updateListItem('projects', idx, 'link', e.target.value)}
                          placeholder="Live / GitHub Link (Renders as Live Link ↗)"
                          className="ats-input"
                        />
                      </div>
                      <input
                        type="text"
                        value={
                          Array.isArray(proj.tech_stack)
                            ? proj.tech_stack.join(', ')
                            : proj.tech_stack || ''
                        }
                        onChange={(e) =>
                          updateListItem(
                            'projects',
                            idx,
                            'tech_stack',
                            e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean)
                          )
                        }
                        placeholder="Tech Stack (comma-separated)"
                        className="ats-input"
                      />
                      <textarea
                        rows={2}
                        value={proj.description || ''}
                        onChange={(e) =>
                          updateListItem('projects', idx, 'description', e.target.value)
                        }
                        placeholder="Quantified description & impact..."
                        className="ats-input resize-none"
                      />
                    </div>
                  ))}
                </div>

                {/* Education Editor */}
                <div className="space-y-2.5 pt-2 border-t border-white/80">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-950">Education</span>
                    <button
                      type="button"
                      onClick={() =>
                        addListItem('education', {
                          degree: '',
                          institution: '',
                          year: '',
                          score: '',
                        })
                      }
                      className="ws-pill-btn px-3 py-1 rounded-full text-[11px] font-extrabold text-blue-800 cursor-pointer"
                    >
                      + Add Education
                    </button>
                  </div>
                  {(builderData.education || []).map((edu, idx) => (
                    <div key={idx} className="ats-inner-tile rounded-2xl p-3.5 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-extrabold uppercase text-blue-800">
                          Education #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeListItem('education', idx)}
                          className="text-[11px] font-bold text-rose-600 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={edu.degree || ''}
                          onChange={(e) => updateListItem('education', idx, 'degree', e.target.value)}
                          placeholder="Degree / Course"
                          className="ats-input"
                        />
                        <input
                          type="text"
                          value={edu.institution || ''}
                          onChange={(e) =>
                            updateListItem('education', idx, 'institution', e.target.value)
                          }
                          placeholder="Institution"
                          className="ats-input"
                        />
                        <input
                          type="text"
                          value={edu.year || ''}
                          onChange={(e) => updateListItem('education', idx, 'year', e.target.value)}
                          placeholder="Duration / Year"
                          className="ats-input"
                        />
                        <input
                          type="text"
                          value={edu.score || ''}
                          onChange={(e) => updateListItem('education', idx, 'score', e.target.value)}
                          placeholder="CGPA / Percentage"
                          className="ats-input"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Certifications Editor */}
                <div className="space-y-2.5 pt-2 border-t border-white/80">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-950">Certifications</span>
                    <button
                      type="button"
                      onClick={() =>
                        addListItem('certifications', {
                          name: '',
                          issuer: '',
                          year: '',
                          link: '',
                        })
                      }
                      className="ws-pill-btn px-3 py-1 rounded-full text-[11px] font-extrabold text-blue-800 cursor-pointer"
                    >
                      + Add Certification
                    </button>
                  </div>
                  {(builderData.certifications || []).map((cert, idx) => (
                    <div key={idx} className="ats-inner-tile rounded-2xl p-3.5 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-extrabold uppercase text-blue-800">
                          Certification #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeListItem('certifications', idx)}
                          className="text-[11px] font-bold text-rose-600 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={cert.name || ''}
                          onChange={(e) =>
                            updateListItem('certifications', idx, 'name', e.target.value)
                          }
                          placeholder="Certification Name"
                          className="ats-input"
                        />
                        <input
                          type="text"
                          value={cert.issuer || ''}
                          onChange={(e) =>
                            updateListItem('certifications', idx, 'issuer', e.target.value)
                          }
                          placeholder="Issuing Organization"
                          className="ats-input"
                        />
                        <input
                          type="text"
                          value={cert.year || ''}
                          onChange={(e) =>
                            updateListItem('certifications', idx, 'year', e.target.value)
                          }
                          placeholder="Year"
                          className="ats-input"
                        />
                        <input
                          type="text"
                          value={cert.link || ''}
                          onChange={(e) =>
                            updateListItem('certifications', idx, 'link', e.target.value)
                          }
                          placeholder="Credential Link (Renders as Credential ↗)"
                          className="ats-input"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Custom Sections Editor */}
                <div className="space-y-3 pt-2 border-t border-white/80">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-extrabold text-slate-950 block">
                        Custom Resume Sections ({(builderData.custom_sections || []).length})
                      </span>
                      <span className="text-[11px] font-medium text-slate-600">
                        Add Achievements, Hackathons, Publications, Volunteering, or Languages
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddCustomSection}
                      className="ws-btn-primary px-3.5 py-1.5 rounded-full text-[11px] font-extrabold cursor-pointer"
                    >
                      + Add Custom Section
                    </button>
                  </div>

                  {(builderData.custom_sections || []).map((csec, secIdx) => (
                    <div
                      key={secIdx}
                      className="ats-inner-tile rounded-2xl p-4 space-y-3 border-blue-200/80"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={csec.title || ''}
                          onChange={(e) =>
                            handleUpdateCustomSectionTitle(secIdx, e.target.value)
                          }
                          placeholder="Custom Section Heading (e.g., Hackathons)"
                          className="ats-input flex-1 font-extrabold"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddCustomSectionEntry(secIdx)}
                          className="ws-pill-btn px-3 py-2 rounded-xl text-[11px] font-extrabold text-blue-800 shrink-0 cursor-pointer"
                        >
                          + Add Entry
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomSection(secIdx)}
                          className="px-2.5 py-2 rounded-xl bg-rose-50 text-rose-700 text-[11px] font-extrabold shrink-0 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>

                      {(csec.items || []).map((item, itemIdx) => {
                        const obj =
                          typeof item === 'object' && item !== null
                            ? item
                            : { title: String(item), subtitle: '', year: '', link: '', description: '' };
                        return (
                          <div
                            key={itemIdx}
                            className="p-3 rounded-xl bg-white/75 border border-white space-y-2"
                          >
                            <div className="flex justify-between items-center">
                              <span className="text-[10px] font-extrabold text-slate-600">
                                Entry #{itemIdx + 1}
                              </span>
                              {(csec.items || []).length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveCustomSectionEntry(secIdx, itemIdx)
                                  }
                                  className="text-[10px] font-bold text-rose-600 cursor-pointer"
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="text"
                                value={obj.title || ''}
                                onChange={(e) =>
                                  handleUpdateCustomSectionEntry(
                                    secIdx,
                                    itemIdx,
                                    'title',
                                    e.target.value
                                  )
                                }
                                placeholder="Title / Award"
                                className="ats-input"
                              />
                              <input
                                type="text"
                                value={obj.subtitle || ''}
                                onChange={(e) =>
                                  handleUpdateCustomSectionEntry(
                                    secIdx,
                                    itemIdx,
                                    'subtitle',
                                    e.target.value
                                  )
                                }
                                placeholder="Organization"
                                className="ats-input"
                              />
                              <input
                                type="text"
                                value={obj.year || ''}
                                onChange={(e) =>
                                  handleUpdateCustomSectionEntry(
                                    secIdx,
                                    itemIdx,
                                    'year',
                                    e.target.value
                                  )
                                }
                                placeholder="Year"
                                className="ats-input"
                              />
                            </div>
                            <input
                              type="text"
                              value={obj.link || ''}
                              onChange={(e) =>
                                handleUpdateCustomSectionEntry(
                                  secIdx,
                                  itemIdx,
                                  'link',
                                  e.target.value
                                )
                              }
                              placeholder="Optional Link (https://...)"
                              className="ats-input"
                            />
                            <textarea
                              rows={2}
                              value={obj.description || ''}
                              onChange={(e) =>
                                handleUpdateCustomSectionEntry(
                                  secIdx,
                                  itemIdx,
                                  'description',
                                  e.target.value
                                )
                              }
                              placeholder="Details..."
                              className="ats-input resize-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              {/* RIGHT: Sticky Live Paper Preview */}
              <div className="lg:col-span-6 lg:sticky lg:top-24 ats-glass-card rounded-[2rem] p-5 space-y-3">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <ResumeColorIcon className="w-4 h-4" />
                    <span className="text-xs font-extrabold text-slate-950">
                      Live Preview —{' '}
                      {templates.find((t) => t.id === selectedTemplate)?.name || "Jake's LaTeX SWE"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFullPreviewModalOpen(true)}
                    className="text-[11px] font-extrabold text-blue-700 hover:underline cursor-pointer"
                  >
                    Full-Screen View ↗
                  </button>
                </div>

                <LiveResumeDocumentPreview
                  data={builderData}
                  templateId={selectedTemplate}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================
          POPUP 1: FULL-SCREEN LIQUID GLASS DOCUMENT PREVIEW & EXPORT MODAL
          ================================================================ */}
      <AnimatePresence>
        {fullPreviewModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 14 }}
              className="ats-modal-glass w-full max-w-4xl max-h-[90vh] rounded-[2.2rem] flex flex-col overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-white/80 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5">
                  <ResumeColorIcon className="w-5 h-5" />
                  <h3 className="text-base font-extrabold text-slate-950">
                    {draftName || 'ATS Resume'} — Full-Screen Preview
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setFullPreviewModalOpen(false)}
                  className="ws-pill-btn w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold text-slate-800 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="p-6 overflow-y-auto flex-1">
                <LiveResumeDocumentPreview data={builderData} templateId={selectedTemplate} />
              </div>

              <div className="px-6 py-4 border-t border-white/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(downloadingFormat)}
                    onClick={() => handleDownloadBuiltResume('pdf')}
                    className="ws-btn-primary px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {downloadingFormat === 'pdf' ? 'Exporting PDF...' : '⬇ Download PDF'}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(downloadingFormat)}
                    onClick={() => handleDownloadBuiltResume('docx')}
                    className="ws-pill-btn px-4 py-2 rounded-xl text-xs font-extrabold text-slate-900 cursor-pointer disabled:opacity-50"
                  >
                    {downloadingFormat === 'docx' ? 'Exporting DOCX...' : '⬇ Download DOCX'}
                  </button>
                  <button
                    type="button"
                    disabled={pushingToResumes}
                    onClick={() => {
                      setFullPreviewModalOpen(false);
                      handleSendBuiltToResumesPage();
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Use in Resumes Page →
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setFullPreviewModalOpen(false)}
                  className="ws-pill-btn px-5 py-2 rounded-xl text-xs font-extrabold text-slate-900 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================
          POPUP 2: BUILT RESUME ADDED TO RESUMES PAGE CONFIRMATION MODAL
          ================================================================ */}
      <AnimatePresence>
        {pushedSuccessModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.93, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.93, y: 12 }}
              className="ats-modal-glass w-full max-w-md rounded-[2.2rem] p-6 sm:p-7 text-center space-y-4"
            >
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 shadow-sm mx-auto flex items-center justify-center">
                <ResumeColorIcon className="w-7 h-7" />
              </div>

              <h3 className="text-lg font-extrabold text-slate-950">
                Resume Added to Workspace!
              </h3>

              <p className="text-xs text-slate-700 font-medium leading-relaxed">
                <strong>{pushedSuccessModal.resume_name}</strong> has been saved to your{' '}
                <strong>Resumes</strong> page. Click below to run the 5-Step AI Analysis and make
                it your active resume.
              </p>

              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPushedSuccessModal(null)}
                  className="ws-pill-btn px-4 py-2.5 rounded-2xl text-xs font-extrabold text-slate-800 cursor-pointer"
                >
                  Stay in Builder
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/resumes')}
                  className="ws-btn-primary px-5 py-2.5 rounded-2xl text-xs font-extrabold cursor-pointer"
                >
                  Go to Resumes & Analyze →
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================
          POPUP 3: ULTRA-FROSTED LIQUID GLASS DELETE DRAFT WARNING MODAL
          ================================================================ */}
      <AnimatePresence>
        {deleteTargetVersion && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !deletingVersion && setDeleteTargetVersion(null)}
            className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-lg flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 14 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="ats-danger-modal-glass w-full max-w-md rounded-[2.4rem] p-6 sm:p-8 text-center space-y-5"
            >
              {/* Ambient Liquid Glass Glow Orbs */}
              <div className="pointer-events-none absolute -top-14 -right-14 w-44 h-44 rounded-full bg-gradient-to-br from-rose-400/30 via-pink-400/15 to-amber-300/25 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-16 -left-14 w-44 h-44 rounded-full bg-gradient-to-tr from-rose-500/20 via-white/30 to-sky-300/20 blur-2xl" />

              <div className="relative z-10 ats-danger-icon-orb w-16 h-16 rounded-3xl mx-auto flex items-center justify-center text-rose-600">
                <svg viewBox="0 0 24 24" fill="none" className="w-8 h-8" stroke="currentColor" strokeWidth="2.2">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                  />
                </svg>
              </div>

              <div className="relative z-10 space-y-2">
                <span className="inline-block px-3 py-1 rounded-full bg-white/85 border border-rose-200/80 text-[10.5px] font-extrabold uppercase tracking-wider text-rose-700 shadow-2xs">
                  Permanent Deletion Warning
                </span>
                <h3 className="text-lg sm:text-xl font-extrabold text-slate-950">
                  Delete Saved Resume Draft?
                </h3>
                <p className="text-xs text-slate-700 font-medium leading-relaxed">
                  You are about to permanently delete{' '}
                  <strong className="text-slate-950">“{deleteTargetVersion.version_name}”</strong>.
                  This saved draft cannot be recovered once deleted (any copies already sent to your{' '}
                  <strong>Resumes</strong> page will remain safe).
                </p>
              </div>

              <div className="relative z-10 flex items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={deletingVersion}
                  onClick={() => setDeleteTargetVersion(null)}
                  className="ws-pill-btn px-5 py-2.5 rounded-2xl text-xs font-extrabold text-slate-800 cursor-pointer disabled:opacity-50"
                >
                  Keep Draft
                </button>
                <button
                  type="button"
                  disabled={deletingVersion}
                  onClick={handleConfirmDeleteVersion}
                  className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white text-xs font-extrabold shadow-[0_10px_24px_-6px_rgba(225,29,72,0.45)] cursor-pointer disabled:opacity-50"
                >
                  {deletingVersion ? 'Deleting...' : 'Yes, Delete Draft'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}